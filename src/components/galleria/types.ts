export interface GalleriaItem {
    itemImageSrc: string;
    thumbnailImageSrc: string;
    alt?: string;
    title?: string;
}

export interface GalleriaResponsiveOption {
    breakpoint: string;
    numVisible: number;
}
