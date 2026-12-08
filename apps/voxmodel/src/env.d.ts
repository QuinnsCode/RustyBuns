// The Worker's bindings (rustybuns.config.ts), typed by hand like the other rwsdk apps.
declare namespace Cloudflare {
  interface Env {
    ASSETS: { fetch(req: Request): Promise<Response> };
    /** Where the VoxCPM2 bridge listens. Empty means http://127.0.0.1:8808. */
    VOXCPM_URL?: string;
  }
}

declare module "cloudflare:workers" {
  export const env: Cloudflare.Env;
}
