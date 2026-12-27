/* tslint:disable */
/* eslint-disable */

export class Paradise {
    free(): void;
    [Symbol.dispose](): void;
    advance_clock(seconds: number): void;
    clock(seconds: number): void;
    cycles(): number;
    dial(delta: number): void;
    finish_load(seconds: number): void;
    /**
     * Update the frame and return RGBA bytes.  Empty when nothing changed.
     */
    frame_rgba(): Uint8Array;
    /**
     * Create a machine from an H717ROM1 package.  The package must remain
     * unchanged for the lifetime of the machine; `Paradise` owns its copy.
     */
    constructor(_package: Uint8Array | number[]);
    note(): number;
    /**
     * Read a range of the emulated 16 MiB SPI flash.  Returns an empty array
     * if the request is invalid or the flash reported an error.
     */
    read_flash(offset: number, length: number): Uint8Array;
    restore_save(data: Uint8Array | number[]): boolean;
    rtc(): number;
    save(): Uint8Array;
    set_buttons(mask: number): void;
    stats(): Float64Array;
    step(budget: number): number;
    /**
     * Write bytes into the emulated flash overlay.  The caller is responsible
     * for updating the game's settings-page checksum before calling.
     */
    write_flash(offset: number, data: Uint8Array | number[]): boolean;
}

/**
 * Convert a user-supplied 16 MiB Sonix flash dump plus device key into the
 * H717ROM1 package consumed by `Paradise`.  This is the same format the H717
 * offline packer writes; pages are stored uncompressed to avoid a second copy
 * of 16 MiB of flash and to keep the import local and fast.
 */
export function prepare_raw_dump(raw: Uint8Array | number[], device_key: number): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly h717_destroy: (a: number) => void;
    readonly h717_frame: (a: number, b: number) => number;
    readonly h717_flash_read: (a: number, b: number, c: number, d: number) => number;
    readonly h717_finish_load: (a: number, b: number) => void;
    readonly h717_buttons: (a: number, b: number) => void;
    readonly h717_flash_write: (a: number, b: number, c: number, d: number) => number;
    readonly h717_restore_save: (a: number, b: number, c: number) => number;
    readonly h717_advance_clock: (a: number, b: number) => void;
    readonly h717_create_reader: (a: number, b: number, c: number) => number;
    readonly h717_rtc: (a: number) => number;
    readonly h717_dial: (a: number, b: number) => void;
    readonly h717_note: (a: number) => number;
    readonly h717_save: (a: number, b: number, c: number) => number;
    readonly h717_step: (a: number, b: number) => number;
    readonly h717_clock: (a: number, b: number) => void;
    readonly h717_stats: (a: number, b: number) => void;
    readonly h717_cycles: (a: number) => bigint;
    readonly __wbg_paradise_free: (a: number, b: number) => void;
    readonly paradise_advance_clock: (a: number, b: number) => void;
    readonly paradise_clock: (a: number, b: number) => void;
    readonly paradise_cycles: (a: number) => number;
    readonly paradise_dial: (a: number, b: number) => void;
    readonly paradise_finish_load: (a: number, b: number) => void;
    readonly paradise_frame_rgba: (a: number) => [number, number];
    readonly paradise_new: (a: number, b: number) => [number, number, number];
    readonly paradise_note: (a: number) => number;
    readonly paradise_read_flash: (a: number, b: number, c: number) => [number, number];
    readonly paradise_restore_save: (a: number, b: number, c: number) => number;
    readonly paradise_rtc: (a: number) => number;
    readonly paradise_save: (a: number) => [number, number];
    readonly paradise_set_buttons: (a: number, b: number) => void;
    readonly paradise_stats: (a: number) => [number, number];
    readonly paradise_step: (a: number, b: number) => number;
    readonly paradise_write_flash: (a: number, b: number, c: number, d: number) => number;
    readonly prepare_raw_dump: (a: number, b: number, c: number) => [number, number, number, number];
    readonly h717_uart_rx: (a: number, b: number, c: number) => number;
    readonly h717_uart_tx: (a: number, b: number, c: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
