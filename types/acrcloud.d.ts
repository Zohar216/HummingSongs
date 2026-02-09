declare module "acrcloud" {
  interface AcrCloudOptions {
    host: string;
    access_key: string;
    access_secret: string;
    audio_format?: string;
    sample_rate?: number;
    audio_channels?: number;
  }
  interface AcrCloudInstance {
    identify(buffer: Buffer): Promise<unknown>;
  }
  const AcrCloud: new (options: AcrCloudOptions) => AcrCloudInstance;
  export = AcrCloud;
}
