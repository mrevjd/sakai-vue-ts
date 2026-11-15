// One import point for icons. Each export is named after the PrimeIcons glyph it replaces (pi-home
// becomes IconHome) so a port is a rename, and a derived project adds an icon by adding one line.
import { Star } from '@lucide/vue';
import { h, type FunctionalComponent } from 'vue';

export {
    AlignLeft as IconAlignLeft, // pi-align-left
    ChevronsDown as IconAngleDoubleDown, // pi-angle-double-down
    ChevronsLeft as IconAngleDoubleLeft, // pi-angle-double-left
    ChevronsRight as IconAngleDoubleRight, // pi-angle-double-right
    ChevronsUp as IconAngleDoubleUp, // pi-angle-double-up
    ChevronDown as IconAngleDown, // pi-angle-down
    ChevronLeft as IconAngleLeft, // pi-angle-left
    ChevronRight as IconAngleRight, // pi-angle-right
    ChevronUp as IconAngleUp, // pi-angle-up
    Apple as IconApple, // pi-apple
    ArrowDown as IconArrowDown, // pi-arrow-down
    ArrowLeft as IconArrowLeft, // pi-arrow-left
    ArrowRight as IconArrowRight, // pi-arrow-right
    ArrowUp as IconArrowUp, // pi-arrow-up
    Ban as IconBan, // pi-ban
    Menu as IconBars, // pi-bars
    Bell as IconBell, // pi-bell
    Book as IconBook, // pi-book
    Bookmark as IconBookmark, // pi-bookmark
    Briefcase as IconBriefcase, // pi-briefcase
    Calendar as IconCalendar, // pi-calendar
    CalendarPlus as IconCalendarPlus, // pi-calendar-plus
    ChartBar as IconChartBar, // pi-chart-bar
    Check as IconCheck, // pi-check
    CircleCheck as IconCheckCircle, // pi-check-circle
    SquareCheck as IconCheckSquare, // pi-check-square
    Circle as IconCircle, // pi-circle
    CircleOff as IconCircleOff, // pi-circle-off
    Clock as IconClock, // pi-clock
    Copy as IconClone, // pi-clone
    CloudUpload as IconCloudUpload, // pi-cloud-upload
    Settings as IconCog, // pi-cog
    MessageSquare as IconComment, // pi-comment
    Compass as IconCompass, // pi-compass
    Copy as IconCopy, // pi-copy
    Monitor as IconDesktop, // pi-desktop
    MessageCircle as IconDiscord, // pi-discord (lucide ships no brand icons)
    DollarSign as IconDollar, // pi-dollar
    Download as IconDownload, // pi-download
    EllipsisVertical as IconEllipsisV, // pi-ellipsis-v
    Mail as IconEnvelope, // pi-envelope
    CircleAlert as IconExclamationCircle, // pi-exclamation-circle
    TriangleAlert as IconExclamationTriangle, // pi-exclamation-triangle
    ExternalLink as IconExternalLink, // pi-external-link
    Eye as IconEye, // pi-eye
    EyeOff as IconEyeSlash, // pi-eye-slash
    ThumbsUp as IconFacebook, // pi-facebook (lucide ships no brand icons)
    Smile as IconFaceSmile, // pi-face-smile
    File as IconFile, // pi-file
    // pi-filter-fill has no export of its own: IconFilter with fill-current is the filled funnel
    // (DataTableFilterMenu draws an active filter that way).
    Funnel as IconFilter, // pi-filter
    FunnelX as IconFilterSlash, // pi-filter-slash
    ExternalLink as IconGithub, // pi-github (lucide ships no brand icons)
    Globe as IconGlobe, // pi-globe
    Search as IconGoogle, // pi-google (lucide ships no brand icons)
    Heart as IconHeart, // pi-heart
    House as IconHome, // pi-home
    IdCard as IconIdCard, // pi-id-card
    Image as IconImage, // pi-image
    Inbox as IconInbox, // pi-inbox
    Info as IconInfoCircle, // pi-info-circle
    List as IconList, // pi-list
    Lock as IconLock, // pi-lock
    LockOpen as IconLockOpen, // pi-lock-open
    Map as IconMap, // pi-map
    MapPin as IconMapMarker, // pi-map-marker
    LayoutGrid as IconMicrosoft, // pi-microsoft (lucide ships no brand icons)
    Minus as IconMinus, // pi-minus
    Smartphone as IconMobile, // pi-mobile
    Moon as IconMoon, // pi-moon
    Palette as IconPalette, // pi-palette
    Paperclip as IconPaperclip, // pi-paperclip
    Pause as IconPause, // pi-pause
    Pencil as IconPencil, // pi-pencil
    SquarePen as IconPenToSquare, // pi-pen-to-square
    Play as IconPlay, // pi-play
    Plus as IconPlus, // pi-plus
    Power as IconPowerOff, // pi-power-off
    Hexagon as IconPrime, // pi-prime
    Printer as IconPrint, // pi-print
    MessageCircleQuestionMark as IconQuestion, // pi-question
    CircleHelp as IconQuestionCircle, // pi-question-circle
    RefreshCw as IconRefresh, // pi-refresh
    RotateCw as IconRotate, // pi-rotate (stands in for pi-refresh as ImagePreview's rotate control)
    Save as IconSave, // pi-save
    Search as IconSearch, // pi-search
    ZoomOut as IconSearchMinus, // pi-search-minus
    ZoomIn as IconSearchPlus, // pi-search-plus
    Share2 as IconShareAlt, // pi-share-alt
    Shield as IconShield, // pi-shield
    ShoppingCart as IconShoppingCart, // pi-shopping-cart
    LogIn as IconSignIn, // pi-sign-in
    LogOut as IconSignOut, // pi-sign-out
    ArrowUpDown as IconSort, // pi-sort (stands in for pi-sort-alt)
    LoaderCircle as IconSpinner, // pi-spinner
    Star as IconStar, // pi-star (StarRating fills it with a fill-* class)
    Sun as IconSun, // pi-sun
    Table as IconTable, // pi-table
    Tablet as IconTablet, // pi-tablet
    Tag as IconTag, // pi-tag
    X as IconTimes, // pi-times
    CircleX as IconTimesCircle, // pi-times-circle
    Trash2 as IconTrash, // pi-trash
    LockOpen as IconUnlock, // pi-unlock
    Upload as IconUpload, // pi-upload
    User as IconUser, // pi-user
    UserPen as IconUserEdit, // pi-user-edit
    UserPlus as IconUserPlus, // pi-user-plus
    Users as IconUsers, // pi-users
    Video as IconVideo, // pi-video
    Maximize as IconWindowMaximize, // pi-window-maximize
    Minimize as IconWindowMinimize // pi-window-minimize
} from '@lucide/vue';

// Data that names pi-star-fill (NodeService's Movies, Al Pacino and Robert De Niro) cannot add a fill class, so the
// solid glyph is its own export for resolveIcon to find: the Lucide star filled with its stroke colour.
export const IconStarFill: FunctionalComponent = (_props, { attrs }) => h(Star, { ...attrs, fill: 'currentColor' }); // pi-star-fill
