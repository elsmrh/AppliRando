type Scale<K extends string | number> = Record<K, string>;

export declare const palette: {
  forest: Scale<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900>;
  safety: Scale<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700>;
  mineral: Scale<50 | 100 | 150 | 200 | 300 | 400 | 500 | 600 | 800 | 900 | 950>;
  amber: Scale<50 | 100 | 200 | 400 | 500 | 700>;
  sky: Scale<50 | 100 | 200 | 500 | 700>;
  danger: Scale<50 | 100 | 200 | 400 | 500 | 600>;
};
