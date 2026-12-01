import { useState } from "react";
import styled, { css, keyframes } from "styled-components";

const foldAway = keyframes`
  0% { transform: rotateX(0); }
  50%, 100% { transform: rotateX(-90deg); }
`;

const coverBottom = keyframes`
  0%, 49% { visibility: visible; }
  50%, 100% { visibility: hidden; }
`;

const foldIn = keyframes`
  0%, 50% { transform: rotateX(90deg); }
  98%, 100% { transform: rotateX(0); }
`;

const settle = keyframes`
  from { visibility: visible; }
  to { visibility: hidden; }
`;

const glyphSlot = css`
  --digit-height: 1.16em;
  display: inline-grid;
  place-items: center;
  height: var(--digit-height);
  line-height: 1;
  vertical-align: -0.23em;
`;

const Separator = styled.span`
  ${glyphSlot}
`;

const Digit = styled.span`
  ${glyphSlot}
  position: relative;
  width: 0.66em;
  margin-inline: 0.015em;
  border-radius: 3px;
  background: linear-gradient(#172e40 50%, #112335 50%);
  box-shadow: inset 0 0 0 1px rgb(146 213 231 / 19%);

  &::after {
    position: absolute;
    z-index: 2;
    inset: 50% 0 auto;
    height: 1px;
    background: rgb(0 9 15 / 67%);
    pointer-events: none;
    content: "";
  }
`;

const Flaps = styled.span`
  display: none;

  @media (prefers-reduced-motion: no-preference) {
    position: absolute;
    z-index: 1;
    inset: 0;
    display: block;
    perspective: 4em;
    pointer-events: none;
    animation: ${settle} 480ms steps(1, end) both;
  }
`;

const Half = styled.span`
  position: absolute;
  inset-inline: 0;
  height: 50%;
  overflow: hidden;
  backface-visibility: hidden;

  > span {
    position: absolute;
    inset-inline: 0;
    display: grid;
    place-items: center;
    height: var(--digit-height);
  }
`;

const OldTop = styled(Half)`
  top: 0;
  background: #172e40;
  transform-origin: bottom;
  animation: ${foldAway} 480ms ease-in both;

  > span {
    top: 0;
  }
`;

const Bottom = styled(Half)`
  bottom: 0;
  background: #112335;

  > span {
    bottom: 0;
  }
`;

const OldBottom = styled(Bottom)`
  animation: ${coverBottom} 480ms linear both;
`;

const NewBottom = styled(Bottom)`
  transform-origin: top;
  animation: ${foldIn} 480ms ease-out both;
`;

export function FlipReadout({ value }: { value: string }) {
  const [reading, setReading] = useState({
    before: value,
    current: value,
    revision: 0,
  });

  if (reading.current !== value) {
    // Update the pair before React commits the new digits.
    setReading({
      before: reading.current,
      current: value,
      revision: reading.revision + 1,
    });
  }

  return (
    <>
      <span className="home-visually-hidden">{value}</span>
      <span aria-hidden="true">
        {Array.from(value, (character, index) => {
          const position = index - value.length;
          if (!/[0-9]/.test(character)) {
            return <Separator key={position}>{character}</Separator>;
          }

          // Align the lowest digits when a value gains a digit or separator.
          const previous = reading.before.at(position) ?? "";
          return (
            <Digit key={position}>
              {character}
              {character !== previous && (
                <Flaps key={reading.revision}>
                  <OldTop>
                    <span>{previous}</span>
                  </OldTop>
                  <OldBottom>
                    <span>{previous}</span>
                  </OldBottom>
                  <NewBottom>
                    <span>{character}</span>
                  </NewBottom>
                </Flaps>
              )}
            </Digit>
          );
        })}
      </span>
    </>
  );
}
