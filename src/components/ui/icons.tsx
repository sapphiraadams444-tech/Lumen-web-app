import type { SVGProps } from 'react';
import { ICON_PATHS } from './icon-paths';

/**
 * Every icon in Lumen is a Phosphor icon, in outline AND filled versions:
 *   <Home />          outline (default)
 *   <Home filled />   filled (active nav, earned badges, ratings)
 * Only the paths Lumen uses are bundled: scripts/build-icons.mjs generates
 * icon-paths.ts from @phosphor-icons/core (outline for all; filled/bold only where listed below).
 * Add an icon here, then run `npm run icons`.
 * Exported under stable app-level names so components never import an icon library directly.
 */
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref' | 'fill' | 'dangerouslySetInnerHTML'> {
  size?: number | string;
  /** Solid version of the icon. */
  filled?: boolean;
  /** Kept for API compatibility: ≥ 2.25 renders the bold weight (if generated). */
  strokeWidth?: number;
}
export type IconComponent = ((props: IconProps) => React.JSX.Element) & { displayName?: string };

/** Weights beyond outline, per icon (read by the generator, so only these paths ship). */
export const BOLD: string[] = ['check'];
export const FILL: string[] = [
  // active navigation
  'house',
  'compass',
  'book-open',
  'medal',
  'user',
  'download-simple',
  'lifebuoy',
  'flask',
  'squares-four',
  // player and quiz results
  'play',
  'pause',
  'check-circle',
  // ratings, assistant, celebrations, earned badges
  'star',
  'sparkle',
  'confetti',
  'trophy',
  'graduation-cap',
  'fire',
  'moon',
  'feather',
  'download-simple',
  'seal-check',
];

function icon(asset: string, name: string): IconComponent {
  const Icon = ({ size = 24, filled, strokeWidth, ...rest }: IconProps) => {
    const paths = ICON_PATHS[asset];
    const markup = filled && paths.fill ? paths.fill : strokeWidth && strokeWidth >= 2.25 && paths.bold ? paths.bold : paths.regular;
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        width={size}
        height={size}
        fill="currentColor"
        focusable="false"
        {...rest}
        // Trusted, build-time generated SVG path data (never user input).
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    );
  };
  Icon.displayName = name;
  return Icon;
}

// Navigation & layout
export const Home = icon('house', 'Home');
export const Compass = icon('compass', 'Compass');
export const BookOpen = icon('book-open', 'BookOpen');
export const BookOpenText = icon('book-open-text', 'BookOpenText');
export const Award = icon('medal', 'Award');
export const UserRound = icon('user', 'UserRound');
export const LifeBuoy = icon('lifebuoy', 'LifeBuoy');
export const Bell = icon('bell', 'Bell');
export const LogOut = icon('sign-out', 'LogOut');
export const Search = icon('magnifying-glass', 'Search');
export const SearchX = icon('magnifying-glass-minus', 'SearchX');
export const SlidersHorizontal = icon('sliders-horizontal', 'SlidersHorizontal');
export const ArrowLeft = icon('arrow-left', 'ArrowLeft');
export const ArrowRight = icon('arrow-right', 'ArrowRight');
export const ChevronRight = icon('caret-right', 'ChevronRight');
export const ChevronDown = icon('caret-down', 'ChevronDown');
export const X = icon('x', 'X');
export const Wrench = icon('wrench', 'Wrench');
export const Settings = icon('gear-six', 'Settings');
export const SquaresFour = icon('squares-four', 'SquaresFour');
export const Hammer = icon('hammer', 'Hammer');
export const Circuitry = icon('circuitry', 'Circuitry');
export const Cpu = icon('cpu', 'Cpu');
export const Code = icon('code', 'Code');
export const Terminal = icon('terminal-window', 'Terminal');
export const PencilSimple = icon('pencil-simple', 'PencilSimple');
export const Eraser = icon('eraser', 'Eraser');
export const NotePencil = icon('note-pencil', 'NotePencil');
export const PathIcon = icon('path', 'PathIcon');
export const Brain = icon('brain', 'Brain');
export const Chalkboard = icon('chalkboard-simple', 'Chalkboard');
export const UsersThree = icon('users-three', 'UsersThree');
export const Student = icon('student', 'Student');
export const Plug = icon('plug', 'Plug');
export const Flask = icon('flask', 'Flask');
export const ShieldCheck = icon('shield-check', 'ShieldCheck');
export const CloudCheck = icon('cloud-check', 'CloudCheck');
export const CloudUpload = icon('cloud-arrow-up', 'CloudUpload');
export const Database = icon('database', 'Database');
export const Plus = icon('plus', 'Plus');
export const Sun = icon('sun', 'Sun');
export const Lightning = icon('lightning', 'Lightning');
export const World = icon('globe-hemisphere-west', 'World');

// Status
export const Check = icon('check', 'Check');
export const CheckCircle2 = icon('check-circle', 'CheckCircle2');
export const BadgeCheck = icon('seal-check', 'BadgeCheck');
export const AlertCircle = icon('warning-circle', 'AlertCircle');
export const AlertTriangle = icon('warning', 'AlertTriangle');
export const XCircle = icon('x-circle', 'XCircle');
export const Info = icon('info', 'Info');
export const Loader = icon('circle-notch', 'Loader');
export const Loader2 = icon('circle-notch', 'Loader2');
export const Lock = icon('lock', 'Lock');

// Network & data
export const Wifi = icon('wifi-high', 'Wifi');
export const WifiOff = icon('wifi-slash', 'WifiOff');
export const CloudOff = icon('cloud-slash', 'CloudOff');
export const Download = icon('download-simple', 'Download');
export const Feather = icon('feather', 'Feather');
export const RefreshCw = icon('arrows-clockwise', 'RefreshCw');
export const RotateCcw = icon('arrow-counter-clockwise', 'RotateCcw');
export const Trash2 = icon('trash', 'Trash2');

// Learning
export const PlayCircle = icon('play-circle', 'PlayCircle');
export const Play = icon('play', 'Play');
export const Pause = icon('pause', 'Pause');
export const Video = icon('video-camera', 'Video');
export const Headphones = icon('headphones', 'Headphones');
export const FileQuestion = icon('exam', 'FileQuestion');
export const ListChecks = icon('list-checks', 'ListChecks');
export const Clock = icon('clock', 'Clock');
export const Timer = icon('timer', 'Timer');
export const Signal = icon('cell-signal-high', 'Signal');
export const Star = icon('star', 'Star');
export const Target = icon('target', 'Target');
export const Coin = icon('coin', 'Coin');
export const Flame = icon('fire', 'Flame');
export const Moon = icon('moon', 'Moon');
export const Trophy = icon('trophy', 'Trophy');
export const GraduationCap = icon('graduation-cap', 'GraduationCap');
export const PartyPopper = icon('confetti', 'PartyPopper');
export const Lightbulb = icon('lightbulb', 'Lightbulb');
export const CalendarClock = icon('calendar-check', 'CalendarClock');
export const Languages = icon('translate', 'Languages');
export const Globe = icon('globe', 'Globe');
export const Move = icon('arrows-out-cardinal', 'Move');
export const Sparkles = icon('sparkle', 'Sparkles');
export const SendHorizontal = icon('paper-plane-right', 'SendHorizontal');
export const Headset = icon('headset', 'Headset');

// Categories
export const BarChart3 = icon('chart-bar', 'BarChart3');
export const Palette = icon('palette', 'Palette');
export const Briefcase = icon('briefcase', 'Briefcase');
export const MessageSquareText = icon('chat-text', 'MessageSquareText');
export const Rocket = icon('rocket-launch', 'Rocket');
export const PiggyBank = icon('piggy-bank', 'PiggyBank');

// Commerce, sharing, devices
export const CreditCard = icon('credit-card', 'CreditCard');
export const Landmark = icon('bank', 'Landmark');
export const Copy = icon('copy', 'Copy');
export const Share2 = icon('share-network', 'Share2');
export const ImageDown = icon('image-square', 'ImageDown');
export const FileDown = icon('file-pdf', 'FileDown');
export const MessageCircle = icon('whatsapp-logo', 'MessageCircle');
export const Whatsapp = icon('whatsapp-logo', 'Whatsapp');
export const Linkedin = icon('linkedin-logo', 'Linkedin');
export const Mail = icon('envelope', 'Mail');
export const Eye = icon('eye', 'Eye');
export const EyeOff = icon('eye-slash', 'EyeOff');
export const Laptop = icon('laptop', 'Laptop');
export const Smartphone = icon('device-mobile', 'Smartphone');

// Arduino workbench view controls
export const RotateCw = icon('arrow-clockwise', 'RotateCw');
export const ZoomIn = icon('magnifying-glass-plus', 'ZoomIn');
export const ZoomOut = icon('magnifying-glass-minus', 'ZoomOut');
export const FrameCorners = icon('frame-corners', 'FrameCorners');
export const CornersOut = icon('corners-out', 'CornersOut');
export const CornersIn = icon('corners-in', 'CornersIn');
export const Stop = icon('stop', 'Stop');
export const Tag = icon('tag', 'Tag');
export const Hand = icon('hand', 'Hand');
export const Undo = icon('arrow-u-up-left', 'Undo');
export const Minus = icon('minus', 'Minus');
export const CaretUp = icon('caret-up', 'CaretUp');
