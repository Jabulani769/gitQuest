<script lang="ts">
import { BADGE_ICONS, type CareerBadge } from "../game/career.ts";

interface Props {
  /** The badge to celebrate, or null when the queue is empty. */
  badge: CareerBadge | null;
  onDismiss: () => void;
}

let { badge, onDismiss }: Props = $props();
</script>

{#if badge}
  <div class="celebration" role="dialog" aria-modal="false" aria-label="Badge earned">
    <span class="spark" aria-hidden="true">✦</span>
    <span class="badge-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none">
        <path
          d={BADGE_ICONS[badge.id] ?? BADGE_ICONS.hello}
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <div class="copy">
      <p class="eyebrow">Badge earned</p>
      <p class="label">{badge.label}</p>
      <p class="muted note">Added to your profile.</p>
    </div>
    <button type="button" class="btn btn-primary small" onclick={onDismiss}>Nice!</button>
  </div>
{/if}

<style>
  .celebration {
    position: fixed;
    right: 24px;
    bottom: 24px;
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 14px;
    max-width: min(420px, calc(100vw - 32px));
    padding: 14px 16px;
    background: var(--surface);
    border: 1px solid var(--v2-mint);
    border-radius: 14px;
    box-shadow: var(--v2-shadow), 0 0 32px rgb(94 234 212 / 0.22);
    animation: badge-in 240ms ease-out;
  }

  .spark {
    position: absolute;
    top: -10px;
    left: -6px;
    font-size: 18px;
    color: var(--v2-amber);
    animation: spark 900ms ease-in-out infinite alternate;
  }

  .badge-icon {
    flex: none;
    width: 46px;
    height: 46px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    background: var(--v2-teal);
    color: #ffffff;
  }

  .copy {
    min-width: 0;
    flex: 1;
  }

  .eyebrow {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--v2-mint);
  }

  .label {
    margin: 2px 0 0;
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
  }

  .note {
    margin: 2px 0 0;
    font-size: 12px;
  }

  @keyframes badge-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.97);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes spark {
    from {
      transform: scale(0.9) rotate(-8deg);
    }
    to {
      transform: scale(1.1) rotate(8deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(:root:not([data-motion="off"])) .celebration,
    :global(:root:not([data-motion="off"])) .spark {
      animation: none;
    }
  }
</style>
