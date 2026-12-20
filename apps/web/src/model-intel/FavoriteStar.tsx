import type { ModelRef } from "./types";

export interface FavoriteStarProps {
  readonly modelRef: ModelRef;
  readonly favorite: boolean;
  onToggle(ref: ModelRef): void;
}

/** Star/unstar one provider+model pair. */
export function FavoriteStar({ modelRef, favorite, onToggle }: FavoriteStarProps) {
  return (
    <button
      type="button"
      className="model-intel-star"
      data-testid={`favorite-star-${modelRef.providerId}-${modelRef.model}`}
      aria-pressed={favorite}
      aria-label={
        favorite
          ? `Unfavorite ${modelRef.providerName} ${modelRef.model}`
          : `Favorite ${modelRef.providerName} ${modelRef.model}`
      }
      title={favorite ? "Remove favorite" : "Add favorite"}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(modelRef);
      }}
    >
      {favorite ? "★" : "☆"}
    </button>
  );
}
