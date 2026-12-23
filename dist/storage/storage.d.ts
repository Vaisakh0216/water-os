/**
 * Where uploaded files (delivery photos, product photos) are kept. The API only talks to this
 * interface, so production can swap the local-disk version for object storage
 * (for example S3 in the UAE region) without touching the features that use it.
 */
export interface FileStorage {
    put(key: string, data: Buffer, contentType: string): Promise<void>;
    /** Returns null when the file does not exist. */
    get(key: string): Promise<Buffer | null>;
    /** Removes a file that is no longer referenced. Missing files are ignored. */
    remove(key: string): Promise<void>;
}
export declare const FILE_STORAGE: unique symbol;
/** Keeps files under one folder on the API server's disk. For development and single-server installs. */
export declare class LocalDiskStorage implements FileStorage {
    private readonly root;
    constructor(root: string);
    private path;
    put(key: string, data: Buffer): Promise<void>;
    get(key: string): Promise<NonSharedBuffer | null>;
    remove(key: string): Promise<void>;
}
/** Works out the image type from the file's first bytes, not from what the client claims. */
export declare function sniffImage(buf: Buffer): {
    contentType: string;
    ext: string;
} | null;
