export interface FileRule {
    accept?: string;
    // Tested for truthiness, as in PrimeVue: unset or 0 means no limit.
    maxFileSize?: number;
}

export interface RejectedFile {
    file: File;
    message: string;
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

// PrimeVue 4.5.5's FileUpload formatSize verbatim (k = 1024, dm = 3, parseFloat drops trailing
// zeros), so the rejection message reads as it did before the migration.
export function formatSize(bytes: number): string {
    if (bytes <= 0) return '0 B';
    const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), UNITS.length - 1);
    return `${parseFloat((bytes / 1024 ** exponent).toFixed(3))} ${UNITS[exponent]}`;
}

// PrimeVue 4.5.5's isFileTypeValid: a rule with a `*` compares the part before the slash, any other rule
// matches the exact MIME type (case-sensitive) or the file's last extension (case-insensitive).
function typeClass(type: string): string {
    return type.substring(0, type.indexOf('/'));
}

function matchesAccept(file: File, accept: string): boolean {
    const extension = `.${file.name.split('.').pop()}`.toLowerCase();
    return accept
        .split(',')
        .map((rule) => rule.trim())
        .some((rule) => (rule.includes('*') ? typeClass(file.type) === typeClass(rule) : file.type === rule || extension === rule.toLowerCase()));
}

export function validateFiles(files: File[], rule: FileRule): { accepted: File[]; rejected: RejectedFile[] } {
    const accepted: File[] = [];
    const rejected: RejectedFile[] = [];
    for (const file of files) {
        if (rule.accept && !matchesAccept(file, rule.accept)) {
            rejected.push({ file, message: `${file.name}: Invalid file type, allowed file types: ${rule.accept}.` });
        } else if (rule.maxFileSize && file.size > rule.maxFileSize) {
            rejected.push({ file, message: `${file.name}: Invalid file size, file size should be smaller than ${formatSize(rule.maxFileSize)}.` });
        } else {
            accepted.push(file);
        }
    }
    return { accepted, rejected };
}
