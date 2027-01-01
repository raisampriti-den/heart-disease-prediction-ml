interface BeatingHeartIconProps {
  className?: string;
  size?: number;
  animated?: boolean;
  tone?: 'coral' | 'navy' | 'ivory' | 'teal';
}

export function BeatingHeartIcon({
  className = '',
  size = 24,
  animated = true,
  tone = 'coral',
}: BeatingHeartIconProps) {
  const fills: Record<NonNullable<BeatingHeartIconProps['tone']>, { main: string; highlight: string; ring: string }> = {
    coral: { main: '#EE6F68', highlight: '#FCEBEF', ring: '#F4B6C2' },
    navy: { main: '#0D1B2A', highlight: '#F4B6C2', ring: '#4D9E9B' },
    ivory: { main: '#FAF7F4', highlight: '#FFFFFF', ring: '#F4B6C2' },
    teal: { main: '#4D9E9B', highlight: '#E0F2F1', ring: '#87C4C1' },
  };
  const palette = fills[tone];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`${animated ? 'cv-heartbeat-soft' : ''} ${className}`}
    >
      <path
        d="M18 30.8C17.4 30.8 5.2 22.8 5.2 13.4C5.2 8.9 8.6 5.6 12.8 5.6C15.1 5.6 17 6.8 18 8.5C19 6.8 20.9 5.6 23.2 5.6C27.4 5.6 30.8 8.9 30.8 13.4C30.8 22.8 18.6 30.8 18 30.8Z"
        fill={palette.main}
      />
      <path
        d="M11.6 11.2C10.2 12.1 9.5 13.6 9.6 15.2"
        stroke={palette.highlight}
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.82"
      />
      <path
        d="M12.5 19.6H15.1L16.8 15.6L19.1 22.6L21.1 17.6L22.5 19.6H24.2"
        stroke={palette.highlight}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.92"
      />
    </svg>
  );
}
