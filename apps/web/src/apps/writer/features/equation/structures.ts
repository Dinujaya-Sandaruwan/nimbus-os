import { SLOT } from './equationView';

/**
 * Equation ▸ Structures: Word's templates for fractions, scripts, radicals
 * and the rest, in LaTeX with slots to fill in, then its common examples.
 */

export interface Template {
  label: string;
  latex: string;
}

export interface Structure {
  name: string;
  /** What the ribbon button shows, drawn as math. */
  icon: string;
  tip: string;
  sections: { heading: string; templates: Template[] }[];
}

const S = SLOT;
const t = (label: string, latex: string): Template => ({ label, latex });

export const STRUCTURES: Structure[] = [
  {
    name: 'Fraction',
    icon: '\\frac{x}{y}',
    tip: 'Insert a fraction into your equation.',
    sections: [
      {
        heading: 'Fraction',
        templates: [
          t('Stacked Fraction', `\\frac{${S}}{${S}}`),
          t('Skewed Fraction', `{}^{${S}}\\!/_{${S}}`),
          t('Linear Fraction', `${S}/${S}`),
          t('Small Fraction', `\\tfrac{${S}}{${S}}`),
        ],
      },
      {
        heading: 'Common Fractions',
        templates: [
          t('Differential', '\\frac{dy}{dx}'),
          t('Differential', '\\frac{\\Delta y}{\\Delta x}'),
          t('Partial Differential', '\\frac{\\partial y}{\\partial x}'),
          t('Differential', '\\frac{\\delta y}{\\delta x}'),
          t('Pi Over 2', '\\frac{\\pi}{2}'),
        ],
      },
    ],
  },
  {
    name: 'Script',
    icon: 'e^x',
    tip: 'Add superscripts or subscripts.',
    sections: [
      {
        heading: 'Subscripts and Superscripts',
        templates: [
          t('Superscript', `${S}^{${S}}`),
          t('Subscript', `${S}_{${S}}`),
          t('Subscript-Superscript', `${S}_{${S}}^{${S}}`),
          t('Left Subscript-Superscript', `{}_{${S}}^{${S}}${S}`),
        ],
      },
      {
        heading: 'Common Subscripts and Superscripts',
        templates: [
          t('Subscript-Superscript', 'x_{y^2}'),
          t('Subscript-Superscript', 'e^{-i\\omega t}'),
          t('Superscript', 'x^2'),
          t('Left Subscript-Superscript', '{}_{1}^{n}Y'),
        ],
      },
    ],
  },
  {
    name: 'Radical',
    icon: '\\sqrt[n]{x}',
    tip: 'Insert a root.',
    sections: [
      {
        heading: 'Radicals',
        templates: [
          t('Square Root', `\\sqrt{${S}}`),
          t('Radical with Degree', `\\sqrt[${S}]{${S}}`),
          t('Square Root with Degree', `\\sqrt[2]{${S}}`),
          t('Cube Root', `\\sqrt[3]{${S}}`),
        ],
      },
      {
        heading: 'Common Radicals',
        templates: [
          t('Quadratic Formula Numerator', '\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}'),
          t('Pythagorean Hypotenuse', '\\sqrt{a^2+b^2}'),
        ],
      },
    ],
  },
  {
    name: 'Integral',
    icon: '\\int_{-x}^{x}',
    tip: 'Insert an integral.',
    sections: [
      {
        heading: 'Integrals',
        templates: [
          t('Integral', `\\int ${S}`),
          t('Integral with Limits', `\\int_{${S}}^{${S}}${S}`),
          t('Double Integral', `\\iint ${S}`),
          t('Double Integral with Limits', `\\iint_{${S}}^{${S}}${S}`),
          t('Triple Integral', `\\iiint ${S}`),
          t('Triple Integral with Limits', `\\iiint_{${S}}^{${S}}${S}`),
        ],
      },
      {
        heading: 'Contour Integrals',
        templates: [
          t('Contour Integral', `\\oint ${S}`),
          t('Contour Integral with Limits', `\\oint_{${S}}^{${S}}${S}`),
        ],
      },
      {
        heading: 'Differentials',
        templates: [
          t('Differential x', 'dx'),
          t('Differential y', 'dy'),
          t('Differential theta', 'd\\theta'),
        ],
      },
    ],
  },
  {
    name: 'Large Operator',
    icon: '\\sum_{i=0}^{n}',
    tip: 'Insert summations, products and other large operators.',
    sections: [
      {
        heading: 'Summations',
        templates: [
          t('Summation', `\\sum ${S}`),
          t('Summation with Limits', `\\sum_{${S}}^{${S}}${S}`),
          t('Summation with Subscript Limit', `\\sum_{${S}}${S}`),
        ],
      },
      {
        heading: 'Products and Coproducts',
        templates: [
          t('Product', `\\prod_{${S}}^{${S}}${S}`),
          t('Coproduct', `\\coprod_{${S}}^{${S}}${S}`),
        ],
      },
      {
        heading: 'Unions and Intersections',
        templates: [
          t('Union', `\\bigcup_{${S}}^{${S}}${S}`),
          t('Intersection', `\\bigcap_{${S}}^{${S}}${S}`),
          t('Logical Or', `\\bigvee_{${S}}^{${S}}${S}`),
          t('Logical And', `\\bigwedge_{${S}}^{${S}}${S}`),
        ],
      },
      {
        heading: 'Common Large Operators',
        templates: [
          t('Summation', '\\sum_{k}\\binom{n}{k}'),
          t('Summation', '\\sum_{i=0}^{n}'),
          t('Product Example', '\\prod_{k=1}^{n}A_k'),
          t('Union Example', '\\bigcup_{n=1}^{m}\\left(X_n\\cap Y_n\\right)'),
        ],
      },
    ],
  },
  {
    name: 'Bracket',
    icon: '\\{()\\}',
    tip: 'Enclose an expression in brackets.',
    sections: [
      {
        heading: 'Brackets',
        templates: [
          t('Parentheses', `\\left(${S}\\right)`),
          t('Brackets', `\\left[${S}\\right]`),
          t('Braces', `\\left\\{${S}\\right\\}`),
          t('Angle Brackets', `\\left\\langle ${S}\\right\\rangle`),
          t('Floor', `\\left\\lfloor ${S}\\right\\rfloor`),
          t('Ceiling', `\\left\\lceil ${S}\\right\\rceil`),
          t('Absolute Value', `\\left|${S}\\right|`),
          t('Double Bars', `\\left\\|${S}\\right\\|`),
        ],
      },
      {
        heading: 'Cases and Stacks',
        templates: [
          t('Cases (Two Conditions)', `\\begin{cases}${S}\\\\${S}\\end{cases}`),
          t('Cases (Three Conditions)', `\\begin{cases}${S}\\\\${S}\\\\${S}\\end{cases}`),
          t('Stack Object', `\\binom{${S}}{${S}}`),
        ],
      },
      {
        heading: 'Common Brackets',
        templates: [
          t('Cases Example', 'f(x)=\\begin{cases}-x, & x<0\\\\x, & x\\geq 0\\end{cases}'),
          t('Binomial Coefficient', '\\binom{n}{k}'),
          t('Binomial Coefficient', '\\left\\langle\\frac{n}{k}\\right\\rangle'),
        ],
      },
    ],
  },
  {
    name: 'Function',
    icon: '\\sin\\theta',
    tip: 'Insert a trigonometric function.',
    sections: [
      {
        heading: 'Trigonometric Functions',
        templates: ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'].map((name) =>
          t(`${name[0]?.toUpperCase()}${name.slice(1)} Function`, `\\${name} ${S}`),
        ),
      },
      {
        heading: 'Inverse Functions',
        templates: ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'].map((name) =>
          t(`Inverse ${name} Function`, `\\${name}^{-1}${S}`),
        ),
      },
      {
        heading: 'Hyperbolic Functions',
        templates: ['sinh', 'cosh', 'tanh', 'coth'].map((name) =>
          t(`Hyperbolic ${name} Function`, `\\${name} ${S}`),
        ),
      },
      {
        heading: 'Common Functions',
        templates: [
          t('Sine Theta', '\\sin\\theta'),
          t('Cosine 2x', '\\cos 2x'),
          t('Tangent Formula', '\\tan\\theta=\\frac{\\sin\\theta}{\\cos\\theta}'),
        ],
      },
    ],
  },
  {
    name: 'Accent',
    icon: '\\ddot{a}',
    tip: 'Add an accent over or under a character.',
    sections: [
      {
        heading: 'Accents',
        templates: [
          t('Dot', `\\dot{${S}}`),
          t('Double Dot', `\\ddot{${S}}`),
          t('Triple Dot', `\\dddot{${S}}`),
          t('Hat', `\\hat{${S}}`),
          t('Check', `\\check{${S}}`),
          t('Acute', `\\acute{${S}}`),
          t('Grave', `\\grave{${S}}`),
          t('Breve', `\\breve{${S}}`),
          t('Tilde', `\\tilde{${S}}`),
          t('Bar', `\\bar{${S}}`),
          t('Overbar', `\\overline{${S}}`),
          t('Underbar', `\\underline{${S}}`),
          t('Overbrace', `\\overbrace{${S}}`),
          t('Underbrace', `\\underbrace{${S}}`),
          t('Vector Arrow', `\\vec{${S}}`),
          t('Leftwards Arrow Above', `\\overleftarrow{${S}}`),
          t('Rightwards Arrow Above', `\\overrightarrow{${S}}`),
          t('Double Arrow Above', `\\overleftrightarrow{${S}}`),
        ],
      },
      {
        heading: 'Boxed Formulas',
        templates: [t('Boxed Formula', `\\boxed{${S}}`)],
      },
      {
        heading: 'Common Accent Objects',
        templates: [
          t('Overbar Example', '\\overline{AB}'),
          t('Overbar Example', '\\overline{a+b}'),
        ],
      },
    ],
  },
  {
    name: 'Limit and Log',
    icon: '\\lim_{n\\to\\infty}',
    tip: 'Insert a limit, logarithm, minimum or maximum.',
    sections: [
      {
        heading: 'Functions',
        templates: [
          t('Logarithm with Base', `\\log_{${S}}${S}`),
          t('Logarithm', `\\log ${S}`),
          t('Limit', `\\lim_{${S}}${S}`),
          t('Minimum', `\\min_{${S}}${S}`),
          t('Maximum', `\\max_{${S}}${S}`),
          t('Natural Logarithm', `\\ln ${S}`),
        ],
      },
      {
        heading: 'Common Functions',
        templates: [
          t('Limit Example', '\\lim_{n\\to\\infty}\\left(1+\\frac{1}{n}\\right)^n'),
          t('Maximum Example', '\\max_{0\\leq x\\leq 1}xe^{-x^2}'),
        ],
      },
    ],
  },
  {
    name: 'Operator',
    icon: '\\stackrel{\\Delta}{=}',
    tip: 'Insert an operator with text or a symbol over it, or an arrow.',
    sections: [
      {
        heading: 'Basic Operators',
        templates: [
          t('Colon Equal', ':='),
          t('Equal Equal', '=='),
          t('Plus Equal', '+='),
          t('Minus Equal', '-='),
          t('Defined As', '\\stackrel{\\text{def}}{=}'),
          t('Measured By', '\\stackrel{\\text{m}}{=}'),
          t('Delta Equal To', '\\stackrel{\\Delta}{=}'),
        ],
      },
      {
        heading: 'Operator Structures',
        templates: [
          t('Leftwards Arrow with Text', `\\xleftarrow{${S}}`),
          t('Rightwards Arrow with Text', `\\xrightarrow{${S}}`),
          t('Symbol Above', `\\overset{${S}}{${S}}`),
          t('Symbol Below', `\\underset{${S}}{${S}}`),
        ],
      },
      {
        heading: 'Common Operator Structures',
        templates: [
          t('Yields', '\\xrightarrow{\\text{yields}}'),
          t('Delta Arrow', '\\xrightarrow{\\Delta}'),
        ],
      },
    ],
  },
  {
    name: 'Matrix',
    icon: '\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}',
    tip: 'Insert a matrix.',
    sections: [
      {
        heading: 'Empty Matrices',
        templates: [
          [1, 2],
          [2, 1],
          [1, 3],
          [3, 1],
          [2, 2],
          [2, 3],
          [3, 2],
          [3, 3],
        ].map(([rows = 1, cols = 1]) =>
          t(
            `${rows}×${cols} Empty Matrix`,
            `\\begin{matrix}${Array.from({ length: rows }, () => Array(cols).fill(S).join('&')).join('\\\\')}\\end{matrix}`,
          ),
        ),
      },
      {
        heading: 'Dots',
        templates: [
          t('Midline Dots', '\\cdots'),
          t('Baseline Dots', '\\ldots'),
          t('Vertical Dots', '\\vdots'),
          t('Diagonal Dots', '\\ddots'),
        ],
      },
      {
        heading: 'Brackets with Matrices',
        templates: [
          t('Matrix with Parentheses', `\\begin{pmatrix}${S}&${S}\\\\${S}&${S}\\end{pmatrix}`),
          t('Matrix with Brackets', `\\begin{bmatrix}${S}&${S}\\\\${S}&${S}\\end{bmatrix}`),
          t('Determinant', `\\begin{vmatrix}${S}&${S}\\\\${S}&${S}\\end{vmatrix}`),
          t('Identity Matrix 2×2', '\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}'),
          t('Identity Matrix 3×3', '\\begin{pmatrix}1&0&0\\\\0&1&0\\\\0&0&1\\end{pmatrix}'),
        ],
      },
    ],
  },
];
