import type { SVGProps } from "react";

export type MoodType = "轻松" | "平静" | "疲惫" | "低落" | "焦躁";

interface MoodCatProps extends SVGProps<SVGSVGElement> {
  mood: MoodType | string;
  isSelected?: boolean;
}

export function MoodCat({ mood, isSelected = false, className = "", ...props }: MoodCatProps) {
  // Common colors
  const strokeColor = "#5A4A42";

  return (
    <svg
      viewBox="0 0 100 100"
      className={`w-12 h-12 sm:w-14 sm:h-14 max-w-[56px] max-h-[56px] aspect-square transition-transform duration-300 ease-out select-none ${
        isSelected ? "scale-[1.08]" : "scale-100"
      } ${className}`}
      {...props}
    >
      <defs>
        {/* Soft radial shading for standard white cat head */}
        <radialGradient id="mellow-cat-shading" cx="50%" cy="45%" r="55%" fx="50%" fy="35%">
          <stop offset="65%" stopColor="#FFFDF8" />
          <stop offset="100%" stopColor="#F5ECE1" />
        </radialGradient>

        {/* Soft gradient from warm orange at top of head fading to white for 焦躁 */}
        <linearGradient id="mellow-cat-anxious-grad" x1="0%" y1="10%" x2="0%" y2="90%">
          <stop offset="0%" stopColor="#E8A27C" stopOpacity="0.85" />
          <stop offset="42%" stopColor="#FFFDF8" />
          <stop offset="100%" stopColor="#F5ECE1" />
        </linearGradient>
      </defs>

      {/* 1. 轻松 */}
      {mood === "轻松" && (
        <g>
          {/* Cat Head Base */}
          <path
            d="M 26 44 C 20 44, 14 56, 15 68 C 16 80, 28 85, 50 85 C 72 85, 84 80, 85 68 C 86 56, 80 44, 74 44 C 76 34, 82 23, 76 21 C 70 19, 63 32, 59 36 C 54 35, 46 35, 41 36 C 37 32, 30 19, 24 21 C 18 23, 24 34, 26 44 Z"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Sparkle next to right ear */}
          <path
            d="M 83 11 Q 83 17 89 17 Q 83 17 83 23 Q 83 17 77 17 Q 83 17 83 11 Z"
            fill="#F6D77A"
            stroke={strokeColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Happy upward arch eyes (^ ^) */}
          <path
            d="M 32 58 Q 38 51 44 58"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 56 58 Q 62 51 68 58"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Tiny ω mouth */}
          <path
            d="M 44 65 Q 47 68.5 50 65.5 Q 53 68.5 56 65"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Peach blush ovals */}
          <ellipse cx="26" cy="65" rx="6.5" ry="4" fill="#F4C7A8" fillOpacity="0.6" />
          <ellipse cx="74" cy="65" rx="6.5" ry="4" fill="#F4C7A8" fillOpacity="0.6" />
        </g>
      )}

      {/* 2. 平静 */}
      {mood === "平静" && (
        <g>
          {/* Cat Head Base */}
          <path
            d="M 26 44 C 20 44, 14 56, 15 68 C 16 80, 28 85, 50 85 C 72 85, 84 80, 85 68 C 86 56, 80 44, 74 44 C 76 34, 82 23, 76 21 C 70 19, 63 32, 59 36 C 54 35, 46 35, 41 36 C 37 32, 30 19, 24 21 C 18 23, 24 34, 26 44 Z"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Sage-green leaf resting on head between ears */}
          <g transform="translate(0, 2)">
            <path
              d="M 50 35 C 43 32, 42 22, 51 21 C 58 22, 58 32, 50 35 Z"
              fill="#A8B89A"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 50 35 Q 49 26 51 22"
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>

          {/* Relaxed downward curve eyes (‿ ‿) */}
          <path
            d="M 32 55 Q 38 62 44 55"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 56 55 Q 62 62 68 55"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Tiny ω mouth */}
          <path
            d="M 44 66 Q 47 69 50 66 Q 53 69 56 66"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* 3. 疲惫 */}
      {mood === "疲惫" && (
        <g>
          {/* Cat Head with slightly drooping ears */}
          <path
            d="M 24 46 C 18 48, 14 58, 15 70 C 16 81, 28 85, 50 85 C 72 85, 84 81, 85 70 C 86 58, 82 48, 76 46 C 79 38, 86 31, 81 28 C 74 25, 64 36, 59 38 C 54 37, 46 37, 41 38 C 36 36, 26 25, 19 28 C 14 31, 21 38, 24 46 Z"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Soft lavender eye shadows */}
          <ellipse cx="38" cy="61" rx="7" ry="2.8" fill="#D9C2E0" fillOpacity="0.75" />
          <ellipse cx="62" cy="61" rx="7" ry="2.8" fill="#D9C2E0" fillOpacity="0.75" />

          {/* Half-closed flat line eyes (— —) */}
          <path
            d="M 32 58 L 44 58"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 56 58 L 68 58"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Tiny flat mouth */}
          <path
            d="M 46 68 L 54 68"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Small lavender sweat drop on side */}
          <path
            d="M 21 38 C 18 41, 17 45, 20 47 C 23 49, 26 46, 24 43 Z"
            fill="#D9C2E0"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 4. 低落 */}
      {mood === "低落" && (
        <g>
          {/* Light-blue rain cloud above head with raindrops */}
          <g transform="translate(0, -2)">
            <path
              d="M 41 15 C 39 13, 40 9, 45 9 C 47 6, 53 6, 55 8 C 58 7, 63 9, 62 13 C 65 14, 66 18, 62 19 C 59 20, 42 20, 41 15 Z"
              fill="#B7C4D6"
              stroke={strokeColor}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* 3 small raindrops */}
            <line
              x1="45"
              y1="22"
              x2="43"
              y2="27"
              stroke="#B7C4D6"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="52"
              y1="22"
              x2="50"
              y2="27"
              stroke="#B7C4D6"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="59"
              y1="22"
              x2="57"
              y2="27"
              stroke="#B7C4D6"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>

          {/* Cat Head Base */}
          <path
            d="M 26 44 C 20 44, 14 56, 15 68 C 16 80, 28 85, 50 85 C 72 85, 84 80, 85 68 C 86 56, 80 44, 74 44 C 76 34, 82 23, 76 21 C 70 19, 63 32, 59 36 C 54 35, 46 35, 41 36 C 37 32, 30 19, 24 21 C 18 23, 24 34, 26 44 Z"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Soft blue tint on lower cheeks */}
          <ellipse cx="27" cy="66" rx="5.5" ry="3.5" fill="#B7C4D6" fillOpacity="0.45" />
          <ellipse cx="73" cy="66" rx="5.5" ry="3.5" fill="#B7C4D6" fillOpacity="0.45" />

          {/* Sad eyes: drooping brows + dots */}
          <path
            d="M 33 53 Q 38 50 43 54"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="38" cy="59" r="2.8" fill={strokeColor} />

          <path
            d="M 57 54 Q 62 50 67 53"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="62" cy="59" r="2.8" fill={strokeColor} />

          {/* Downturned mouth */}
          <path
            d="M 46 69 Q 50 66 54 69"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* One tiny tear drop under left eye */}
          <path
            d="M 35 63 C 33 66, 32 69, 35 70 C 37 71, 38 68, 36 66 Z"
            fill="#B7C4D6"
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 5. 焦躁 */}
      {mood === "焦躁" && (
        <g>
          {/* Cat Head Base with top orange gradient */}
          <path
            d="M 26 44 C 20 44, 14 56, 15 68 C 16 80, 28 85, 50 85 C 72 85, 84 80, 85 68 C 86 56, 80 44, 74 44 C 76 34, 82 23, 76 21 C 70 19, 63 32, 59 36 C 54 35, 46 35, 41 36 C 37 32, 30 19, 24 21 C 18 23, 24 34, 26 44 Z"
            fill="url(#mellow-cat-anxious-grad)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Small orange-red anger cross mark near right ear */}
          <g transform="translate(76, 28)">
            <path
              d="M -3 0 L 3 0 M 0 -3 L 0 3"
              fill="none"
              stroke="#D95C42"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Small angled corner lines for kawaii anger mark */}
            <path
              d="M -4 -2 Q -2 -2 -2 -4 M 4 -2 Q 2 -2 2 -4 M -4 2 Q -2 2 -2 4 M 4 2 Q 2 2 2 4"
              fill="none"
              stroke="#D95C42"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>

          {/* Wide, small round eyes (white circles with dark outline, tiny pupils) */}
          <circle cx="36" cy="58" r="6" fill="#FFFFFF" stroke={strokeColor} strokeWidth="2.5" />
          <circle cx="36" cy="58" r="2.2" fill={strokeColor} />

          <circle cx="64" cy="58" r="6" fill="#FFFFFF" stroke={strokeColor} strokeWidth="2.5" />
          <circle cx="64" cy="58" r="2.2" fill={strokeColor} />

          {/* Wavy zigzag mouth */}
          <path
            d="M 43 68.5 L 46.5 70.5 L 50 67.5 L 53.5 70.5 L 57 68.5"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 6. 日记小猫 (Journaling Cat) */}
      {(mood === "日记" || mood === "journal") && (
        <g>
          {/* Cat Head Base - shifted slightly up to accommodate the notebook & paws */}
          <path
            d="M 26 37 C 20 37, 14 49, 15 61 C 16 73, 28 78, 50 78 C 72 78, 84 73, 85 61 C 86 49, 80 37, 74 37 C 76 27, 82 16, 76 14 C 70 12, 63 25, 59 29 C 54 28, 46 28, 41 29 C 37 25, 30 12, 24 14 C 18 16, 24 27, 26 37 Z"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Gentle focused downward eyes (watching the diary) */}
          <path
            d="M 33 46 Q 38 52 43 47"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M 57 47 Q 62 52 67 46"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {/* Tiny ω mouth */}
          <path
            d="M 45 54 Q 47.5 57 50 54.5 Q 52.5 57 55 54"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Soft peach blush on cheeks */}
          <ellipse cx="25" cy="51" rx="5.5" ry="3.5" fill="#F4C7A8" fillOpacity="0.6" />
          <ellipse cx="75" cy="51" rx="5.5" ry="3.5" fill="#F4C7A8" fillOpacity="0.6" />

          {/* Little inspiration sparkle near right ear */}
          <path
            d="M 83 18 Q 83 23 88 23 Q 83 23 83 28 Q 83 23 78 23 Q 83 23 83 18 Z"
            fill="#F6D77A"
            stroke={strokeColor}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />

          {/* --- Open Diary in Foreground --- */}
          {/* Sage-green notebook cover */}
          <path
            d="M 17 87 L 18 69 C 22 68, 46 72, 50 73 C 54 72, 78 68, 82 69 L 83 87 C 78 88, 54 92, 50 92 C 46 92, 22 88, 17 87 Z"
            fill="#98AB92"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Left Page (warm ivory) */}
          <path
            d="M 20 85 L 21 67 C 25 66, 46 70, 49 71 L 48 89 C 45 88, 24 85, 20 85 Z"
            fill="#FFFDF8"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Right Page (warm ivory) */}
          <path
            d="M 51 71 C 54 70, 75 66, 79 67 L 80 85 C 76 85, 55 88, 52 89 L 51 71 Z"
            fill="#FFFDF8"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Center spine fold line */}
          <path
            d="M 50 71 L 50 91"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Soft coral bookmark ribbon */}
          <path
            d="M 50 86 Q 48 91 48 95 L 50 93 L 52 95 Q 52 91 50 86 Z"
            fill="#E8A27C"
            stroke={strokeColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Soft handwriting / ruled lines on left page */}
          <line
            x1="25"
            y1="73"
            x2="43"
            y2="75"
            stroke="#C8BCAC"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="25"
            y1="78"
            x2="41"
            y2="80"
            stroke="#C8BCAC"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="26"
            y1="83"
            x2="38"
            y2="84"
            stroke="#C8BCAC"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Soft handwriting lines on right page */}
          <line
            x1="57"
            y1="75"
            x2="74"
            y2="73"
            stroke="#C8BCAC"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="57"
            y1="80"
            x2="68"
            y2="78"
            stroke="#C8BCAC"
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Left Paw resting on the left page */}
          <ellipse
            cx="32"
            cy="71"
            rx="5"
            ry="3.8"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="2.4"
          />
          <line
            x1="31"
            y1="72"
            x2="31"
            y2="74"
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <line
            x1="33"
            y1="72"
            x2="33"
            y2="74"
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinecap="round"
          />

          {/* Pencil body */}
          <polygon
            points="72,57 76,61 68,73 64,69"
            fill="#8FA58A"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Pencil wood cone */}
          <polygon
            points="64,69 68,73 61,78"
            fill="#F5ECE1"
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Pencil lead tip */}
          <polygon points="62.5,76 64,77.5 61,78" fill={strokeColor} />

          {/* Right Paw holding the pencil */}
          <ellipse
            cx="68"
            cy="68"
            rx="5.2"
            ry="4"
            transform="rotate(-20 68 68)"
            fill="url(#mellow-cat-shading)"
            stroke={strokeColor}
            strokeWidth="2.4"
          />
          <line
            x1="66"
            y1="69"
            x2="68"
            y2="71"
            stroke={strokeColor}
            strokeWidth="1.3"
            strokeLinecap="round"
          />

          {/* Tiny writing sparkle under pencil tip */}
          <path
            d="M 68 82 Q 68 85 71 85 Q 68 85 68 88 Q 68 85 65 85 Q 68 85 68 82 Z"
            fill="#F6D77A"
            stroke={strokeColor}
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 7. Neutral Sleepy Cat (When no mood is recorded) */}
      {mood !== "轻松" &&
        mood !== "平静" &&
        mood !== "疲惫" &&
        mood !== "低落" &&
        mood !== "焦躁" &&
        mood !== "日记" &&
        mood !== "journal" && (
          <g>
            {/* Cat Head Base */}
            <path
              d="M 26 44 C 20 44, 14 56, 15 68 C 16 80, 28 85, 50 85 C 72 85, 84 80, 85 68 C 86 56, 80 44, 74 44 C 76 34, 82 23, 76 21 C 70 19, 63 32, 59 36 C 54 35, 46 35, 41 36 C 37 32, 30 19, 24 21 C 18 23, 24 34, 26 44 Z"
              fill="url(#mellow-cat-shading)"
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Peaceful closed eyes */}
            <path
              d="M 32 58 Q 38 61 44 58"
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M 56 58 Q 62 61 68 58"
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Soft subtle peach blush */}
            <ellipse cx="27" cy="65" rx="5" ry="3" fill="#F4C7A8" fillOpacity="0.4" />
            <ellipse cx="73" cy="65" rx="5" ry="3" fill="#F4C7A8" fillOpacity="0.4" />

            {/* Small peaceful mouth */}
            <path
              d="M 45 66 Q 50 69 55 66"
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Tiny kawaii sleepy 'z' */}
            <path
              d="M 78 20 L 84 20 L 78 26 L 84 26"
              fill="none"
              stroke="#A89F91"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 85 13 L 89 13 L 85 17 L 89 17"
              fill="none"
              stroke="#A89F91"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
    </svg>
  );
}

/**
 * JournalCat Component
 * Dedicated icon component for the diary recording section.
 * Represents a gentle, focused cat writing in its open journal with a pencil.
 */
export function JournalCat({
  className = "",
  isSelected = false,
  ...props
}: SVGProps<SVGSVGElement> & { isSelected?: boolean }) {
  return <MoodCat mood="日记" isSelected={isSelected} className={className} {...props} />;
}
