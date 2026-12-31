import { t } from '@lingui/core/macro';
import { BiSolidStar, BiStar } from 'react-icons/bi';
import { cn } from '@aiostreams/ui/core/styling';
import { toggleFavourite, useFavourites } from './favourites';

/** Star button that adds or removes a club from "Your teams". */
export function FavouriteStar({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const favourites = useFavourites();
  const on = favourites.includes(slug);
  return (
    <button
      type="button"
      data-ui="favourite-toggle"
      data-on={on || undefined}
      data-focus="own"
      aria-pressed={on}
      aria-label={on ? t`Remove from your teams` : t`Add to your teams`}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        toggleFavourite(slug);
      }}
      className={cn(
        'shrink-0 rounded-full p-1.5 transition-colors hover:bg-white/10 focus:outline-none',
        className
      )}
    >
      {on ? (
        <BiSolidStar className="text-amber-400" />
      ) : (
        <BiStar className="text-white/40" />
      )}
    </button>
  );
}
