import type * as React from 'react';

/** A responsive image the consumer provides. Real photography only. */
export interface Photo { src?: string; srcSet?: string; sizes?: string; alt?: string; width?: number; height?: number }

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = brass fill, only for Demander un devis. secondary = thin ink outline. ghost = underlined text. Default secondary. */
  variant?: 'primary' | 'secondary' | 'ghost';
  /** md = 48px high, lg = 56px. Default md. */
  size?: 'md' | 'lg';
  /** Renders an <a> when set. */
  href?: string;
  download?: string;
  icon?: 'arrow' | 'download' | 'check' | 'chevron';
  /** Default 'end'. Use 'start' for download. */
  iconPosition?: 'start' | 'end';
  /** While a request runs: keeps full colour, shows three diamond sights lighting in turn in place of the icon, sets aria-busy and ignores clicks. Use it instead of disabled for "Envoi en cours". */
  busy?: boolean;
  children?: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface TagProps {
  /** baize (brass italic) for billiard ranges and client types, neutral (muted italic) for game-room equipment. Default baize. */
  tone?: 'baize' | 'neutral';
  children?: React.ReactNode;
  className?: string;
}
export declare function Tag(props: TagProps): React.ReactElement;

export interface PhotoFrameProps extends Photo {
  /** 4/3 for products, 3/2 for venues, 16/9 for heroes. Default 4/3. */
  ratio?: '4/3' | '3/2' | '16/9' | '1/1';
  caption?: React.ReactNode;
  /** Text under "Photo réelle à fournir" in the empty slot. */
  hint?: string;
  /** Load eagerly with high priority (the hero only). */
  priority?: boolean;
  className?: string;
}
export declare function PhotoFrame(props: PhotoFrameProps): React.ReactElement;

export interface NavItem { label: string; href: string }
export interface SiteHeaderProps {
  /** href or label of the current section, marked aria-current. */
  current?: string;
  /** Defaults to the six main sections. */
  items?: NavItem[];
  /** Supporting pages at the foot of the mobile menu. Defaults to Marques, FAQ, Contact. */
  secondaryItems?: NavItem[];
  /** Shown at the foot of the mobile menu as a tel: link. Leave it out until the real number is confirmed. */
  phone?: string;
  quoteHref?: string;
  homeHref?: string;
  /** Logo with white lettering, shown in Salle (default: the 160 px PNG in Logos). A site serves its own copy. */
  logoDarkSrc?: string;
  /** Logo with black lettering, shown in Jour (default: the 160 px PNG in Logos). */
  logoLightSrc?: string;
  /** Start with the mobile menu open (documentation only). */
  defaultOpen?: boolean;
  className?: string;
}
export declare function SiteHeader(props: SiteHeaderProps): React.ReactElement;

export interface Spec { label: string; value: React.ReactNode }
export interface ProductCardProps {
  name: string;
  href?: string;
  /** Club & Pool, Compétition & Snooker, Sur-mesure professionnel, or an equipment category. */
  range?: string;
  /** Overrides the tone worked out from range. */
  tone?: 'baize' | 'neutral';
  image?: Photo;
  summary?: string;
  /** Up to three key specs; more are ignored. */
  specs?: Spec[];
  /** Default "Sur devis". */
  priceNote?: string;
  /** Default "Voir la fiche". */
  moreLabel?: string;
  className?: string;
}
export declare function ProductCard(props: ProductCardProps): React.ReactElement;

export interface SpecSection { title?: string; rows: Spec[] }
export interface SpecTableProps {
  /** Default "Fiche technique". */
  title?: string;
  model?: string;
  sections?: SpecSection[];
  /** Shorthand for one untitled section. */
  rows?: Spec[];
  download?: { href: string; label?: string; meta?: string; filename?: string };
  className?: string;
}
export declare function SpecTable(props: SpecTableProps): React.ReactElement;

export interface ReferenceCardProps {
  venue: string;
  href?: string;
  /** Hôtel, Salle de jeux, Café, Club. */
  clientType?: string;
  city?: string;
  year?: number | string;
  /** What was installed, in one line. */
  installed?: string;
  image?: Photo;
  className?: string;
}
export declare function ReferenceCard(props: ReferenceCardProps): React.ReactElement;

export interface QuoteValues {
  societe: string;
  type: '' | 'hotel' | 'salle' | 'cafe' | 'club' | 'autre';
  nom: string;
  telephone: string;
  email: string;
  ville: string;
  projets: Array<'tables' | 'equipements' | 'amenagement'>;
  message: string;
}
export interface QuoteFormProps {
  /** Called with the values once they validate. Resolve to show the sent state; reject to show the failure message. */
  onSubmit?: (values: QuoteValues) => Promise<unknown> | void;
  initialValues?: Partial<QuoteValues>;
  title?: string;
  intro?: string;
  successMessage?: string;
  /** Shown beside the submit button and in the failure message. */
  phone?: string;
  className?: string;
}
export declare function QuoteForm(props: QuoteFormProps): React.ReactElement;

export declare function Icon(props: { name: 'menu' | 'close' | 'arrow' | 'chevron' | 'download' | 'check' | 'alert'; size?: number }): React.ReactElement;
export declare function validateQuote(values: QuoteValues): Partial<Record<keyof QuoteValues, string>>;

declare global {
  interface Window {
    UB: {
      Button: typeof Button; Tag: typeof Tag; PhotoFrame: typeof PhotoFrame; SiteHeader: typeof SiteHeader;
      ProductCard: typeof ProductCard; SpecTable: typeof SpecTable; ReferenceCard: typeof ReferenceCard; QuoteForm: typeof QuoteForm;
      Icon: typeof Icon; validateQuote: typeof validateQuote;
    };
  }
}
