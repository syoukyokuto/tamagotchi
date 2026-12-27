//! WebAssembly binding around Capybara's no_std H717/Sonix emulator core.
//!
//! The package format is Capybara's H717ROM1 format: a 64 KiB ready-to-run
//! PRAM image, a 4 KiB mailbox, a page index and compressed (or raw) flash
//! pages.  The web UI imports a dump locally and keeps it in IndexedDB; this
//! crate never touches the network.

use std::ffi::c_void;
use std::slice;
use h717_core::{H717Machine, H717Stats};
use wasm_bindgen::prelude::*;

/// Context pointer handed to the C ABI's page reader.  The data is kept alive
/// by `Paradise` for the entire lifetime of the machine.
#[repr(C)]
struct RomHandle {
    ptr: *const u8,
    len: usize,
}

unsafe extern "C" fn read_rom(context: *mut c_void, offset: u32, out: *mut u8, length: usize) -> bool {
    if context.is_null() || out.is_null() {
        return false;
    }
    let handle = &*(context as *const RomHandle);
    let start = offset as usize;
    let Some(end) = start.checked_add(length) else { return false; };
    if end > handle.len {
        return false;
    }
    let data = slice::from_raw_parts(handle.ptr.add(start), length);
    slice::from_raw_parts_mut(out, length).copy_from_slice(data);
    true
}

#[wasm_bindgen]
pub struct Paradise {
    machine: *mut H717Machine,
    _handle: Box<RomHandle>,
    _package: Box<[u8]>,
    frame: Vec<u16>,
}

#[wasm_bindgen]
impl Paradise {
    /// Create a machine from an H717ROM1 package.  The package must remain
    /// unchanged for the lifetime of the machine; `Paradise` owns its copy.
    #[wasm_bindgen(constructor)]
    pub fn new(package: &[u8]) -> Result<Paradise, JsValue> {
        console_error_panic_hook::set_once();
        if package.len() < 64 || package.len() > 32 * 1024 * 1024 {
            return Err(JsValue::from_str("ROM 包大小不符合要求"));
        }
        let package = package.to_vec().into_boxed_slice();
        let handle = Box::new(RomHandle { ptr: package.as_ptr(), len: package.len() });
        let machine = unsafe {
            h717_core::h717_create_reader(
                Some(read_rom),
                (&*handle as *const RomHandle) as *mut c_void,
                package.len(),
            )
        };
        if machine.is_null() {
            return Err(JsValue::from_str("Capybara 核心无法载入这个 ROM 包"));
        }
        Ok(Paradise { machine, _handle: handle, _package: package, frame: vec![0; 128 * 128] })
    }

    pub fn step(&mut self, budget: u32) -> i32 {
        unsafe { h717_core::h717_step(self.machine, budget) }
    }

    pub fn set_buttons(&mut self, mask: u8) {
        unsafe { h717_core::h717_buttons(self.machine, mask) }
    }

    pub fn dial(&mut self, delta: i32) {
        unsafe { h717_core::h717_dial(self.machine, delta) }
    }

    /// Update the frame and return RGBA bytes.  Empty when nothing changed.
    pub fn frame_rgba(&mut self) -> Vec<u8> {
        let changed = unsafe { h717_core::h717_frame(self.machine, self.frame.as_mut_ptr()) };
        if !changed {
            return Vec::new();
        }
        let mut rgba = vec![0u8; 128 * 128 * 4];
        for (i, &pixel) in self.frame.iter().enumerate() {
            let r = (pixel >> 11) & 31;
            let g = (pixel >> 5) & 63;
            let b = pixel & 31;
            let o = i * 4;
            rgba[o] = ((r << 3) | (r >> 2)) as u8;
            rgba[o + 1] = ((g << 2) | (g >> 4)) as u8;
            rgba[o + 2] = ((b << 3) | (b >> 2)) as u8;
            rgba[o + 3] = 0xFF;
        }
        rgba
    }

    pub fn stats(&self) -> Vec<f64> {
        let mut s = H717Stats::default();
        unsafe { h717_core::h717_stats(self.machine, &mut s) };
        vec![
            s.cycles as f64,
            s.instructions as f64,
            s.skipped_cycles as f64,
            s.waits as f64,
            s.frames as f64,
            s.pc as f64,
            s.error as f64,
            s.sleeping as f64,
            s.baud as f64,
        ]
    }

    pub fn cycles(&self) -> f64 {
        unsafe { h717_core::h717_cycles(self.machine) as f64 }
    }

    pub fn rtc(&self) -> u32 {
        unsafe { h717_core::h717_rtc(self.machine) }
    }

    pub fn note(&self) -> f32 {
        unsafe { h717_core::h717_note(self.machine) }
    }

    pub fn clock(&mut self, seconds: u32) {
        unsafe { h717_core::h717_clock(self.machine, seconds) }
    }

    pub fn advance_clock(&mut self, seconds: u32) {
        unsafe { h717_core::h717_advance_clock(self.machine, seconds) }
    }

    pub fn finish_load(&mut self, seconds: u32) {
        unsafe { h717_core::h717_finish_load(self.machine, seconds) }
    }

    pub fn save(&self) -> Vec<u8> {
        let capacity = unsafe { h717_core::h717_save(self.machine, std::ptr::null_mut(), 0) };
        if capacity == 0 {
            return Vec::new();
        }
        let mut out = vec![0u8; capacity];
        let written = unsafe { h717_core::h717_save(self.machine, out.as_mut_ptr(), out.len()) };
        if written != capacity {
            return Vec::new();
        }
        out
    }

    pub fn restore_save(&mut self, data: &[u8]) -> bool {
        unsafe { h717_core::h717_restore_save(self.machine, data.as_ptr(), data.len()) }
    }

    /// Read a range of the emulated 16 MiB SPI flash.  Returns an empty array
    /// if the request is invalid or the flash reported an error.
    pub fn read_flash(&mut self, offset: u32, length: u32) -> Vec<u8> {
        let len = length as usize;
        if len == 0 {
            return Vec::new();
        }
        if len > 32 * 1024 * 1024 || offset.checked_add(length).is_none() {
            return Vec::new();
        }
        let mut out = vec![0u8; len];
        let ok = unsafe {
            h717_core::h717_flash_read(self.machine, offset, out.as_mut_ptr(), length)
        };
        if ok { out } else { Vec::new() }
    }

    /// Write bytes into the emulated flash overlay.  The caller is responsible
    /// for updating the game's settings-page checksum before calling.
    pub fn write_flash(&mut self, offset: u32, data: &[u8]) -> bool {
        if data.is_empty() {
            return true;
        }
        if data.len() > 32 * 1024 * 1024 || offset.checked_add(data.len() as u32).is_none() {
            return false;
        }
        unsafe { h717_core::h717_flash_write(self.machine, offset, data.as_ptr(), data.len() as u32) }
    }
}

impl Drop for Paradise {
    fn drop(&mut self) {
        unsafe { h717_core::h717_destroy(self.machine) }
    }
}

mod aes;
mod sonix;

const H717_PAGE: usize = 4096;
const H717_PRAM_SIZE: usize = 64 * 1024;
const H717_MAILBOX_SIZE: usize = 4096;
const H717_PAGE_COUNT: usize = 4096;
const H717_PRAM_OFFSET: usize = 64;
const H717_MAILBOX_OFFSET: usize = H717_PRAM_OFFSET + H717_PRAM_SIZE;
const H717_INDEX_OFFSET: usize = H717_MAILBOX_OFFSET + H717_MAILBOX_SIZE;
const H717_DATA_OFFSET: usize = H717_INDEX_OFFSET + H717_PAGE_COUNT * 12;

fn put32(buf: &mut [u8], offset: usize, value: u32) {
    buf[offset..offset + 4].copy_from_slice(&value.to_le_bytes());
}

fn crc32(bytes: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in bytes {
        crc ^= byte as u32;
        for _ in 0..8 {
            crc = if crc & 1 != 0 { (crc >> 1) ^ 0xEDB8_8320 } else { crc >> 1 };
        }
    }
    !crc
}

/// Convert a user-supplied 16 MiB Sonix flash dump plus device key into the
/// H717ROM1 package consumed by `Paradise`.  This is the same format the H717
/// offline packer writes; pages are stored uncompressed to avoid a second copy
/// of 16 MiB of flash and to keep the import local and fast.
#[wasm_bindgen]
pub fn prepare_raw_dump(raw: &[u8], device_key: u32) -> Result<Vec<u8>, JsValue> {
    if raw.len() != 16 * 1024 * 1024 {
        return Err(JsValue::from_str("原始 Flash 必须是 16 MiB（16,777,216 字节）"));
    }
    if !sonix::SonixImage::is_sonix(raw) {
        return Err(JsValue::from_str("文件不是可识别的 Sonix 固件镜像"));
    }
    let image = sonix::SonixImage::load(raw, Some(device_key))
        .map_err(|_| JsValue::from_str("无法解析 Sonix load table"))?;
    if !image.decrypted {
        return Err(JsValue::from_str("设备密钥不正确，无法解密启动代码"));
    }
    let table = image.primary().clone();
    let src = table.user_code.flash_offset();
    let end = (src + table.user_code.len as usize).min(image.flash.len());
    if src >= end {
        return Err(JsValue::from_str("load table 没有用户代码区域"));
    }
    let mut pram = vec![0u8; H717_PRAM_SIZE];
    let n = (end - src).min(H717_PRAM_SIZE);
    pram[..n].copy_from_slice(&image.flash[src..src + n]);
    let sp = u32::from_le_bytes(pram[0..4].try_into().unwrap());
    let pc = u32::from_le_bytes(pram[4..8].try_into().unwrap());
    let reset = pc & !1;
    let bootable = sp & 3 == 0
        && ((0x1800_0000..=0x1804_0000).contains(&sp)
            || (0x2000_0000..=0x2004_0000).contains(&sp))
        && pc & 1 != 0
        && reset >= 8
        && (reset as usize) < end - src;
    if !bootable {
        return Err(JsValue::from_str("解密后的启动向量无效；请检查设备密钥和 ROM 版本"));
    }
    let xip_base = if table.sram_code.addr != 0 {
        table.sram_code.addr
    } else {
        table.user_code.addr.wrapping_add(table.user_code.len)
    };
    let mut mailbox = vec![0u8; H717_MAILBOX_SIZE];
    // Same boot-info block Capybara's loader installs after bootrom handoff.
    put32(&mut mailbox, 0xF60, 0x2000_0000);
    put32(&mut mailbox, 0x818, xip_base);

    let total = H717_DATA_OFFSET + image.flash.len();
    let mut package = vec![0u8; total];
    package[..8].copy_from_slice(b"H717ROM1");
    put32(&mut package, 8, 1);
    put32(&mut package, 12, total as u32);
    let flash_crc = crc32(&image.flash);
    put32(&mut package, 16, flash_crc);
    put32(&mut package, 20, device_key);
    put32(&mut package, 24, xip_base);
    put32(&mut package, 28, H717_PAGE as u32);
    put32(&mut package, 32, H717_PAGE_COUNT as u32);
    put32(&mut package, 36, H717_PRAM_OFFSET as u32);
    put32(&mut package, 40, H717_MAILBOX_OFFSET as u32);
    put32(&mut package, 44, H717_INDEX_OFFSET as u32);
    put32(&mut package, 48, H717_DATA_OFFSET as u32);
    let header_crc = crc32(&package[..52]);
    put32(&mut package, 52, header_crc);
    put32(&mut package, 56, crc32(&pram));
    put32(&mut package, 60, crc32(&mailbox));
    package[H717_PRAM_OFFSET..H717_PRAM_OFFSET + H717_PRAM_SIZE].copy_from_slice(&pram);
    package[H717_MAILBOX_OFFSET..H717_MAILBOX_OFFSET + H717_MAILBOX_SIZE].copy_from_slice(&mailbox);
    for (page, chunk) in image.flash.chunks_exact(H717_PAGE).enumerate() {
        let entry = H717_INDEX_OFFSET + page * 12;
        put32(&mut package, entry, (H717_DATA_OFFSET + page * H717_PAGE) as u32);
        put32(&mut package, entry + 4, H717_PAGE as u32);
        put32(&mut package, entry + 8, crc32(chunk));
    }
    package[H717_DATA_OFFSET..].copy_from_slice(&image.flash);
    Ok(package)
}
