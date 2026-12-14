import React from 'react';

interface GrowthLogoProps {
  variant: 'header' | 'login';
}

const GrowthLogo = ({ variant }: GrowthLogoProps): React.ReactElement => {
  const size = variant === 'login' ? 76 : 38;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M3 15q9 0 17 7 8-7 17-7v15q-10 0-17 6-7-6-17-6zM20 22v14" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M20 18C19 8 23 4 32 4c0 8-5 14-12 14M17 16C10 16 8 12 8 7c5 0 9 3 9 9" fill="currentColor" stroke="none" />
    </svg>
  );
};

export default GrowthLogo;
