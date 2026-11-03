/** Version of @nimbus/web, injected by Vite at build time. */
declare const __APP_VERSION__: string;

/** A salted hash of the locked folders' password, or null if none is set (lock-verifier.ts). */
declare const __LOCK_VERIFIER__: { salt: string; iterations: number; hash: string } | null;
