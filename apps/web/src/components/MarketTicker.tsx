import { useEffect, useState } from 'react';
import type { MarketQuote } from '@lakehouse/core';

interface MarketTickerProps {
  quotes: MarketQuote[];
  thresholdPct: number;
  showMover?: boolean;
}

function formatPrice(price: number): string {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: price > 1000 ? 0 : 2,
    maximumFractionDigits: price > 1000 ? 0 : 2
  });
}

function formatPct(pct: number): string {
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

interface RollingValueProps {
  value: string;
  prevValue: string;
  dir: 'up' | 'down' | null;
  seq: number;
}

/**
 * Per-character clipped odometer roll. Unchanged glyphs stay completely still
 * while changed digits roll cleanly up (uptick) or down (downtick) inside an
 * inline-grid cell with tabular numerals (zero horizontal jitter).
 */
function RollingValue({ value, prevValue, dir, seq }: RollingValueProps) {
  if (!dir || prevValue === value) {
    return <span className="inline-flex items-baseline leading-[1.2]">{value}</span>;
  }

  const outClass = dir === 'up' ? 'atrium-roll-out-up' : 'atrium-roll-out-down';
  const inClass = dir === 'up' ? 'atrium-roll-in-up' : 'atrium-roll-in-down';

  if (prevValue.length !== value.length) {
    return (
      <span className="atrium-roll-cell" key={seq}>
        <span className={`atrium-roll-layer ${outClass}`} aria-hidden="true">
          {prevValue}
        </span>
        <span className={`atrium-roll-layer ${inClass}`}>{value}</span>
      </span>
    );
  }

  const chars = value.split('');
  const prevChars = prevValue.split('');

  return (
    <span className="inline-flex items-baseline leading-[1.2]">
      {chars.map((ch, idx) => {
        const oldCh = prevChars[idx]!;
        if (oldCh === ch) {
          return <span key={`s-${idx}`}>{ch}</span>;
        }
        return (
          <span className="atrium-roll-cell" key={`r-${idx}-${seq}`}>
            <span className={`atrium-roll-layer ${outClass}`} aria-hidden="true">
              {oldCh}
            </span>
            <span className={`atrium-roll-layer ${inClass}`}>{ch}</span>
          </span>
        );
      })}
    </span>
  );
}

interface TickState {
  symbol: string;
  price: number;
  priceText: string;
  pctText: string;
  prevPriceText: string;
  prevPctText: string;
  dir: 'up' | 'down' | null;
  seq: number;
}

interface MarketQuoteReadoutProps {
  quote: MarketQuote;
  labelPrefix?: string;
  showPrice?: boolean;
}

function MarketQuoteReadout({
  quote,
  labelPrefix,
  showPrice = true
}: MarketQuoteReadoutProps) {
  const priceText = formatPrice(quote.price);
  const pctText = formatPct(quote.changePct24h);

  const [tick, setTick] = useState<TickState>(() => ({
    symbol: quote.symbol,
    price: quote.price,
    priceText,
    pctText,
    prevPriceText: priceText,
    prevPctText: pctText,
    dir: null,
    seq: 0
  }));

  // Derive roll transition synchronously during render so old and new digits
  // enter the DOM on the exact same frame with zero flicker or WAAPI hitch.
  if (tick.symbol !== quote.symbol) {
    setTick({
      symbol: quote.symbol,
      price: quote.price,
      priceText,
      pctText,
      prevPriceText: priceText,
      prevPctText: pctText,
      dir: null,
      seq: 0
    });
  } else if (tick.price !== quote.price || tick.pctText !== pctText) {
    const dir: 'up' | 'down' =
      quote.price > tick.price
        ? 'up'
        : quote.price < tick.price
          ? 'down'
          : quote.changePct24h >= Number.parseFloat(tick.pctText)
            ? 'up'
            : 'down';
    setTick({
      symbol: quote.symbol,
      price: quote.price,
      priceText,
      pctText,
      prevPriceText: tick.priceText,
      prevPctText: tick.pctText,
      dir,
      seq: tick.seq + 1
    });
  }

  const deltaColor =
    quote.changePct24h >= 0
      ? 'var(--nominal-horizon-adaptive)'
      : 'var(--accent-alert)';

  const badgeColor =
    tick.dir === 'up'
      ? 'var(--nominal-horizon-adaptive)'
      : 'var(--accent-alert)';

  const priceFlashClass =
    tick.dir === 'up'
      ? 'atrium-tick-flash-up'
      : tick.dir === 'down'
        ? 'atrium-tick-flash-down'
        : '';

  const chevronCell = (
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-full items-center justify-center"
    >
      {tick.dir && (
        <span
          key={`badge-${tick.seq}`}
          className="atrium-tick-badge inline-flex items-center justify-center"
          style={{ color: badgeColor }}
        >
          <svg width="8" height="8" viewBox="0 0 10 10" fill="currentColor">
            {tick.dir === 'up' ? (
              <polygon points="5,2 9,8 1,8" />
            ) : (
              <polygon points="5,8 9,2 1,2" />
            )}
          </svg>
        </span>
      )}
    </span>
  );

  if (showPrice) {
    return (
      <div
        key={quote.symbol}
        className="atrium-ticker-grid--primary atrium-ticker-swap"
      >
        <span
          className="justify-self-start"
          style={{ color: 'var(--ink-horizon-muted)' }}
        >
          {quote.symbol}
        </span>
        {chevronCell}
        <span
          key={`price-${tick.seq}`}
          className={`justify-self-end ${priceFlashClass}`}
          style={{ color: 'var(--ink-horizon)' }}
        >
          <RollingValue
            value={priceText}
            prevValue={tick.prevPriceText}
            dir={tick.dir}
            seq={tick.seq}
          />
        </span>
        <span
          className="justify-self-end"
          style={{ color: deltaColor }}
        >
          <RollingValue
            value={pctText}
            prevValue={tick.prevPctText}
            dir={tick.dir}
            seq={tick.seq}
          />
        </span>
      </div>
    );
  }

  return (
    <div
      key={quote.symbol}
      className="atrium-ticker-grid--mover atrium-ticker-swap"
    >
      <span
        className="justify-self-start"
        style={{ color: 'var(--accent)' }}
      >
        {labelPrefix ?? 'MOVER'}
      </span>
      <span
        className="justify-self-start"
        style={{ color: 'var(--ink-horizon-muted)' }}
      >
        {quote.symbol}
      </span>
      {chevronCell}
      <span
        className="justify-self-end"
        style={{ color: deltaColor }}
      >
        <RollingValue
          value={pctText}
          prevValue={tick.prevPctText}
          dir={tick.dir}
          seq={tick.seq}
        />
      </span>
    </div>
  );
}

/**
 * Fixed-width ambient market blocks with locked internal CSS Grid tracks so
 * symbol rotations and digit-count changes never bounce horizontally.
 */
export function MarketTicker({
  quotes,
  thresholdPct,
  showMover = true
}: MarketTickerProps) {
  const [marketIdx, setMarketIdx] = useState(0);

  useEffect(() => {
    const handle = window.setInterval(() => {
      setMarketIdx((prev) => prev + 1);
    }, 20_000);
    return () => window.clearInterval(handle);
  }, []);

  const activeQuote = quotes[marketIdx % Math.max(1, quotes.length)];
  const significantMover = showMover
    ? quotes.find(
        (q) =>
          q.symbol !== activeQuote?.symbol &&
          Math.abs(q.changePct24h) >= thresholdPct
      )
    : undefined;

  if (!activeQuote) return null;

  const fontSizeStyle = {
    fontSize: 'calc(clamp(1.05rem, 1.25vw, 1.4rem) * var(--font-scale, 1))'
  };

  return (
    <div
      aria-label="Market ticker"
      className="atrium-mono flex items-center gap-5 tracking-[0.16em]"
      style={fontSizeStyle}
    >
      <div className="atrium-ticker-block" data-ticker-block="primary">
        <MarketQuoteReadout quote={activeQuote} />
      </div>
      {significantMover && (
        <>
          <span
            className="h-4 w-px shrink-0"
            style={{ backgroundColor: 'var(--hairline-horizon)' }}
            aria-hidden="true"
          />
          <div className="atrium-ticker-block" data-ticker-block="mover">
            <MarketQuoteReadout
              quote={significantMover}
              labelPrefix="MOVER"
              showPrice={false}
            />
          </div>
        </>
      )}
    </div>
  );
}
