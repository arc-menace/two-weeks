// postject ships no types; this is the part of its API that build-cli.ts uses.
declare module 'postject' {
    export function inject(
        file: string,
        resourceName: string,
        resource: Buffer,
        options: { sentinelFuse: string; machoSegmentName?: string },
    ): Promise<void>
}
