import type { ReactNode } from 'react';

const classNames = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(' ');

type MediaContent =
  | {
      kind: 'image';
      src: string;
      alt: string;
    }
  | {
      kind: 'video';
      src: string;
      poster?: string;
    }
  | {
      kind: 'node';
      element: ReactNode;
    };

type FooterConfig =
  | { variant: 'none' }
  | { variant: 'primary'; primaryLabel: string; onPrimary: () => void }
  | {
      variant: 'primary-link';
      primaryLabel: string;
      onPrimary: () => void;
      linkLabel: string;
      linkHref?: string;
      onLink?: () => void;
    }
  | { variant: 'pills'; pills: string[] }
  | { variant: 'custom'; content: ReactNode };

export interface MediaCardProps {
  media?: MediaContent;
  title?: string;
  secondary?: string;
  footer?: FooterConfig;
  className?: string;
  secondaryClamp?: number;
}

const mediaPlaceholder = (
  <div className="h-full w-full bg-gray-100" aria-hidden="true" />
);

function renderMedia(media?: MediaContent) {
  const wrapperClass = 'w-full h-44 sm:h-48 overflow-hidden rounded-lg bg-gray-100 flex items-center justify-center';

  if (!media) {
    return <div className={wrapperClass}>{mediaPlaceholder}</div>;
  }

  if (media.kind === 'image') {
    return (
      <div className={wrapperClass}>
        <img
          src={media.src}
          alt={media.alt}
          loading="lazy"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  if (media.kind === 'video') {
    return (
      <div className={wrapperClass}>
        <video
          className="h-full w-full object-contain"
          controls
          poster={media.poster}
        >
          <source src={media.src} />
          Ваш браузер не поддерживает воспроизведение видео.
        </video>
      </div>
    );
  }

  return <div className={wrapperClass}>{media.element}</div>;
}

function renderTitle(title?: string) {
  if (!title) {
    return (
      <div className="h-4 w-40 rounded bg-gray-100" aria-hidden="true" />
    );
  }

  return <h3 className="text-base font-semibold text-gray-900 leading-snug">{title}</h3>;
}

function renderSecondary(secondary?: string, clamp?: number) {
  if (!secondary) {
    return (
      <div className="space-y-2" aria-hidden="true">
        <div className="h-3 w-full rounded bg-gray-100" />
        <div className="h-3 w-4/5 rounded bg-gray-100" />
      </div>
    );
  }

  const clampClass = clamp && clamp > 0 ? `line-clamp-${clamp}` : '';

  return (
    <p className={classNames('text-sm text-gray-600 leading-relaxed', clampClass)}>
      {secondary}
    </p>
  );
}

function renderFooter(footer?: FooterConfig) {
  const baseClass = 'mt-auto border-t border-gray-100 pt-4 flex items-center justify-between gap-2';

  if (!footer) {
    return (
      <div className={baseClass} aria-hidden="true">
        <div className="h-9 w-full rounded bg-gray-100" />
      </div>
    );
  }

  switch (footer.variant) {
    case 'none':
      return null;
    case 'primary':
      return (
        <div className="mt-auto border-t border-gray-100 pt-4 pb-2">
          <button
            type="button"
            onClick={footer.onPrimary}
            className="block w-full rounded-full !bg-purple-600 px-4 py-2 text-sm font-semibold !text-white shadow-sm transition-colors hover:!bg-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:inline-flex sm:w-auto sm:items-center sm:justify-center"
          >
            {footer.primaryLabel}
          </button>
        </div>
      );
    case 'primary-link':
      return (
        <div className={baseClass}>
          <button
            type="button"
            onClick={footer.onPrimary}
            className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            {footer.primaryLabel}
          </button>
          {footer.linkHref ? (
            <a
              href={footer.linkHref}
              onClick={footer.onLink}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              {footer.linkLabel}
            </a>
          ) : (
            <button
              type="button"
              onClick={footer.onLink}
              className="text-sm font-medium text-gray-700 transition-colors hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              {footer.linkLabel}
            </button>
          )}
        </div>
      );
    case 'pills':
      return (
        <div className={classNames(baseClass, 'flex-wrap justify-start gap-2')}>
          {footer.pills.map(pill => (
            <span
              key={pill}
              className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-gray-700 ring-1 ring-gray-200"
            >
              {pill}
            </span>
          ))}
        </div>
      );
    case 'custom':
      return <div className={baseClass}>{footer.content}</div>;
    default:
      return (
        <div className={baseClass} aria-hidden="true">
          <div className="h-9 w-full rounded bg-gray-100" />
        </div>
      );
  }
}

export function MediaCard({ media, title, secondary, footer, className, secondaryClamp = 3 }: MediaCardProps) {
  const cardClass = classNames(
    'flex h-full min-h-[360px] sm:min-h-[420px] lg:min-h-[460px] flex-col gap-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition duration-300 hover:shadow-md focus-within:ring-0 focus-visible:ring-0',
    className
  );

  return (
    <div className={cardClass}>
      {renderMedia(media)}
      {renderTitle(title)}
      {renderSecondary(secondary, secondaryClamp)}
      {renderFooter(footer)}
    </div>
  );
}
