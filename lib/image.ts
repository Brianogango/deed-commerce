/**
 * next/image's getImageProps, imported from the module that holds only that
 * function. Importing it from "next/image" also registers the <Image> client
 * component, which then ships ~5 KB of script on every page even when unused
 * (§17 speed budget). Same output, same image optimiser, no client code.
 * If a Next.js upgrade moves this file, switch back to `from "next/image"`.
 */
export { getImageProps } from "next/dist/shared/lib/image-external-get-image-props";
