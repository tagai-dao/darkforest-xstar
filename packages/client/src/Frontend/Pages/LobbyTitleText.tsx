import styled, { keyframes } from "styled-components";

const letterWave = keyframes`
  0%, 17%, 100% {
    transform: translateY(0);
    color: inherit;
    text-shadow: inherit;
  }

  6% {
    transform: translateY(-0.14em);
    color: #c2fff7;
    text-shadow: 0 0 0.36em #4ce6f4;
  }

  11% {
    transform: translateY(0.025em);
    color: #9cf4ff;
  }
`;

const Glyph = styled.span`
  display: inline-block;

  @media (prefers-reduced-motion: no-preference) {
    animation: ${letterWave} 5.2s ease-in-out infinite;
  }
`;

export function LobbyTitleText({
  text,
  delay = 0,
}: {
  text: string;
  delay?: number;
}) {
  return (
    <>
      <span className="home-visually-hidden">{text}</span>
      <span aria-hidden="true">
        {Array.from(text, (letter, index) =>
          letter === " " ? (
            " "
          ) : (
            <Glyph
              key={index}
              style={{ animationDelay: `${delay + index * 56}ms` }}
            >
              {letter}
            </Glyph>
          ),
        )}
      </span>
    </>
  );
}
