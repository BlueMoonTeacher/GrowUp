import React from 'react';
import './GrowthLogo.css';

interface GrowthLogoProps {
  variant: 'header' | 'login';
}

const logoColors = {
  header: {
    rays: '#ffdf7b', water: '#8ce1ff', stem: '#b1f4c4',
    sproutLeft: '#6ad4a0', sproutRight: '#aff0a0', leafLeft: '#cbec8e',
    leafRight: '#54ce9a', bud: '#ffa68e', sepal: '#88dc9b',
    petal: '#ff947e', soil: '#e3aa70', shade: '#c48553', fleck: '#905332',
  },
  login: {
    rays: '#e69a19', water: '#319aca', stem: '#157452',
    sproutLeft: '#16885f', sproutRight: '#53a852', leafLeft: '#79b84e',
    leafRight: '#0e805d', bud: '#ed7359', sepal: '#18805b',
    petal: '#f07660', soil: '#b97849', shade: '#955a35', fleck: '#75432b',
  },
};

const GrowthLogo = ({ variant }: GrowthLogoProps): React.ReactElement => {
  const colors = logoColors[variant];
  const size = variant === 'header' ? 38 : 108;
  return (
    <svg className="growth-logo" width={size} height={size} viewBox="0 0 112 112"
      fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <g className="growth-sun">
        <circle cx="91" cy="21" r="9" fill="#ffbc3c"/>
        <path d="M91 4v3m0 28v3M74 21h3m28 0h3M79 9l2 2m20 20 2 2M79 33l2-2m20-20 2-2"
          stroke={colors.rays} strokeWidth="2.8"/>
      </g>

      <g fill={colors.water}>
        {[40, 56, 72].map(x => (
          <path key={x} className="growth-drop"
            d={`M${x} 12c-1.4 3.2-5 6.9-5 10a5 5 0 0 0 10 0c0-3.1-3.6-6.8-5-10Z`} />
        ))}
      </g>

      <path d="M56 87Q57 66 52 60" stroke={colors.stem} strokeWidth="4.5"/>
      <g className="growth-first">
        <path d="M54 66C34 70 20 61 17 43c20-2 33 5 37 23Z" fill={colors.sproutLeft}/>
        <path d="M56 67C57 45 72 36 94 37 92 56 79 68 56 67Z" fill={colors.sproutRight}/>
        <path d="M33 52q14 5 22 15m2 0q7-11 21-19" stroke="#d5efb4" strokeWidth="2.6"/>
      </g>
      <path className="growth-stem" pathLength="1" d="M56 69C53 55 60 48 56 29"
        stroke={colors.stem} strokeWidth="4"/>
      <g className="growth-leaves">
        <path d="M56 50C41 51 29 40 29 25c16 1 27 9 27 25Z" fill={colors.leafLeft}/>
        <path d="M57 51C59 37 69 31 83 33 79 45 70 51 57 51Z" fill={colors.leafRight}/>
        <path d="M41 36q10 7 15 15m1 0q6-7 14-10" stroke="#d5efb4" strokeWidth="2.2"/>
      </g>
      <g className="growth-bud">
        <path d="M56 33C46 27 50 18 56 13c8 7 9 15 0 20Z" fill={colors.bud}/>
        <path d="M56 36C49 35 46 30 46 25q7 1 10 6 4-6 11-6-2 9-11 11Z" fill={colors.sepal}/>
      </g>
      <g className="growth-blossom">
        {[0, 72, 144, 216, 288].map(angle => (
          <path key={angle} transform={`rotate(${angle} 56 23)`}
            d="M56 26C53 23 47 19 47 13a9 9 0 0 1 18 0c0 6-5 10-9 13Z" fill={colors.petal}/>
        ))}
        <circle cx="56" cy="23" r="7.3" fill="#ffcf52" stroke="#fff1bf" strokeWidth="2"/>
      </g>

      <path d="M12 100Q17 94 26 93Q31 87 41 87Q51 79 63 83Q74 82 81 90Q92 90 100 100
               Q95 104 85 104Q59 108 28 104Q16 104 12 100Z" fill={colors.soil}/>
      <path d="M12 100Q17 94 26 93Q31 87 41 87Q51 79 63 83Q48 85 42 94Q34 94 28 104Q16 104 12 100Z"
        fill={colors.shade}/>
      <path d="M48 98l4-1m13-7 3 1m10 7h2" stroke={colors.fleck} strokeWidth="3.6"/>
    </svg>
  );
};

export default GrowthLogo;
