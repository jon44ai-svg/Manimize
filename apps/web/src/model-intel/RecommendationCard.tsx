import { FavoriteStar } from "./FavoriteStar";
import { isFavorite } from "./favorites";
import type { Recommendation } from "./pareto";
import type { ModelRef } from "./types";
import type { ModelIntel } from "./useModelIntel";

export interface RecommendationCardProps {
  readonly recommendation: Recommendation;
  readonly intel: ModelIntel;
  onUseModel(ref: ModelRef): void;
}

/** Recommendation card with use-this-model + favorite actions. */
export function RecommendationCard(props: RecommendationCardProps) {
  const recommendation = props.recommendation;
  return (
    <article className="model-intel-card" data-testid="tradeoff-recommendation">
      <div className="model-intel-card-head">
        <span className="model-intel-model-id">
          Recommended: {recommendation.providerId} · {recommendation.model}
        </span>
        <FavoriteStar
          modelRef={{
            providerId: recommendation.providerId,
            providerName: recommendation.providerId,
            model: recommendation.model,
          }}
          favorite={isFavorite(props.intel.favorites, recommendation)}
          onToggle={props.intel.toggleFavorite}
        />
      </div>
      <p className="model-intel-stats">{recommendation.reasoning}</p>
      <button
        type="button"
        data-testid="tradeoff-use-recommended"
        onClick={() =>
          props.onUseModel({
            providerId: recommendation.providerId,
            providerName: recommendation.providerId,
            model: recommendation.model,
          })
        }
      >
        Use this model
      </button>
    </article>
  );
}
