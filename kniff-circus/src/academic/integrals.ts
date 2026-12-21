export interface IntegralProblem {
  before?: string
  formula?: string
  after?: string
}

interface IntegralRound {
  id: string
  title: string
  problems: IntegralProblem[]
}

const tex = String.raw

export const integralRounds: IntegralRound[] = [
  {
    id: 'qualifying-round',
    title: 'Qualifying Round',
    problems: [
      { formula: tex`\int_0^1 \bigl(\tanh^{-1}(x)+\tan^{-1}(x)\bigr)^2\,dx` },
      { formula: tex`\int 6\cos^6(x)-5\cos^4(x)\,dx` },
      { formula: tex`\int_{-\infty}^{\infty}\min\bigl(\operatorname{sech}^4(x),\sinh^4(x)\bigr)\,dx` },
      { formula: tex`\int_1^{\infty}\sqrt{\frac{1}{\lfloor x\rfloor^2}-\{x\}^2}\,dx` },
      {
        formula: tex`\int_0^{\infty}\left\lfloor\frac{1-\lfloor x\rfloor}{1+\lfloor x\rfloor}\right\rfloor
          -\left\lfloor\frac{1-\lfloor\sqrt{x}\rfloor^2}{1+\lfloor\sqrt{x}\rfloor^2}\right\rfloor\,dx`,
      },
      { formula: tex`\lim_{n\to\infty}\sum_{m=0}^{\infty}\int_0^1\left(x\left\{nx+\frac{x}{n}\right\}\right)^m\,dx` },
      { formula: tex`\int_0^{\infty}\sin^5\bigl(2\tan^{-1}(e^x)\bigr)\,dx` },
      { formula: tex`\int_0^2\sum_{n=0}^{\infty}\frac{(-1)^nx^n}{\sqrt{(x^2+1)^{n+1}}}\,dx` },
      { formula: tex`\int_0^{\infty}\max_{a\in\mathbb{Z}_{>0}}\left(\frac{(x+1)^{a-1}}{(x+\lceil x\rceil)^{a+1}}\right)\,dx` },
      { formula: tex`\sum_{n=1}^{\infty}\int_0^{\infty}\frac{x^3+x}{\sinh(nx)}\,dx` },
      {
        formula: tex`\int_0^{\infty}\sum_{n=0}^{\infty}\left(\frac{\sin(\pi x)\sin\bigl(\pi\lfloor x-n+1/2\rfloor\bigr)}
          {\pi x\lfloor x-n+1/2\rfloor}\right)^2\,dx`,
      },
      { formula: tex`\int_0^1\frac{\cos(\log(x))\log(x)-\sin(\log(x))}{\log^2(x)}\,dx` },
      { formula: tex`\int_0^{\infty}\frac{\sin(x)}{x}\cdot\tan^{-1}\left(\frac{e^{\sin^2(x)}}{\sqrt{e}}\right)\,dx` },
      { formula: tex`\int_0^{2\pi}\max(\sin(x),\sin(x^{\circ}))\,dx` },
      { formula: tex`\int_{-1}^1{\sqrt{x}}^{\sqrt{x}-1}(\log(x)+2)\,dx` },
      {
        formula: tex`\int_1^{\infty}\frac{(-1)^{\lfloor x+1\rfloor}}
          {\left\lfloor\displaystyle\sum_{m=1}^{\lfloor x\rfloor}\frac{\lfloor x\rfloor}{m^{\lfloor x\rfloor}}\right\rfloor
           \left\lfloor\displaystyle\sum_{n=1}^{\lfloor x\rfloor}\frac{\lfloor x\rfloor(-1)^{\lfloor x\rfloor+1}}{n^{\lfloor x\rfloor}}\right\rfloor}\,dx`,
      },
      { formula: tex`\int_0^{\frac{2\pi}{3}}\bigl((-1)^{\lfloor2\cos(x)\rfloor}+(-1)^{\lfloor\log(x)\rfloor}\bigr)^{\lfloor x^2\rfloor}\,dx` },
      {
        before: tex`Define a sequence $C_k$ s.t. $C_k=\begin{cases}\frac{k}{2},&\text{even } k\\3k+1,&\text{odd } k\end{cases}$, $\forall k\in\mathbb{Z}$. Find`,
        formula: tex`\lim_{A\to\infty}\int_{-A}^{A}\frac{e^{-A}}{A}\sum_{n=1}^{\infty}\frac{C_nx^n}{n!}\,dx`,
      },
      { formula: tex`\int_0^{\frac{\pi}{2}}\frac{\sin(2x)}{(1+\cos^2(2x))^2}\bigl(\sin^8(x)+\cos^8(x)\bigr)\,dx` },
      { formula: tex`\int_0^{\frac{\pi}{2}}\sum_{k=0}^{\infty}(-1)^k\left(\frac{d^{k^2}}{d^{k^2}x}(\sin(x))\right)^k\,dx` },
    ],
  },
  {
    id: 'quarterfinals',
    title: 'Quarterfinals',
    problems: [
      { formula: tex`\int\frac{dx}{\sqrt[12]{x}+\sqrt[6]{x}+\sqrt[4]{x}+\sqrt[3]{x}}` },
      { formula: tex`\int_0^1\sum_{n=1}^{\infty}\left(\sin\left(\frac{\pi}{4}(2n-1)\right)\frac{x^n}{n}\right)\,dx` },
      { formula: tex`\int_0^{420}\sin(420\pi x)\lfloor-x\rfloor\pmod{420}\,dx` },
      { formula: tex`\int x\left(\frac{8\operatorname{sech}^4(x)-3}{\cosh(x)}\right)\,dx` },
      { formula: tex`\max_{\{a,b,c,d\}=\{1,2,3,4\}}\int_{-\infty}^{\infty}\frac{\cos(ax)-\cos(bx)}{\sqrt[d]{x^c}}\,dx` },
      { formula: tex`\int_0^{\infty}\cos^3(x^2)\,dx` },
      { formula: tex`\det\left(\int_0^{2\pi}\sqrt{e}\begin{pmatrix}1-\cos x&\sin x\\\sin x&1+\cos x\end{pmatrix}\,dx\right)` },
      {
        formula: tex`\int_{-\frac{\pi}{2}}^{\frac{\pi}{2}}
          \frac{\tan^2(x)}{e^{\tan^2(x)}\left(\cos^2(x)+(\cos x)^{\left(x(\cos x)^{\sin^3(x)}+x(\sec x)^{\sin^3(x)}+2\right)}\right)}\,dx`,
      },
      {
        formula: tex`\int_0^\infty\sin(x)\left(\frac{(1^3+2^3+\cdots+\lfloor x\rfloor^3)^2}
          {(1^5+2^5+\cdots+\lfloor x\rfloor^5)+(1^7+2^7+\cdots+\lfloor x\rfloor^7)}\right)^{\lfloor x\rfloor}\,dx`,
      },
      { formula: tex`\int_0^1\log(x)\sqrt{2-x-x^2+2\sqrt{1-x-x^2+x^3}}\,dx` },
      {
        formula: tex`\int_{-\infty}^{\infty}e^{\frac{-x^{16}+14x^{14}-75x^{12}+196x^{10}-269x^8+196x^6-75x^4+14x^2-1}
          {x^{14}-8x^{12}+24x^{10}-34x^8+24x^6-8x^4+x^2}}\,dx`,
      },
      {
        formula: tex`\frac{\int_0^{\frac{\pi}{2}}\sqrt[8]{\tan(x)\sec(x)}\,dx}{\int_0^{\frac{\pi}{2}}\sqrt[4]{\tan(x)\csc(x)}\,dx}`,
      },
      {
        formula: tex`\int_0^{\frac{\pi}{4}}\frac{(\cos(x)+\sin(x))^{\log\left(\frac{\cos(x)-\sin(x)}{e\cos(x)+e\sin(x)}\right)}}
          {(\cos(x)-\sin(x))^{\log\left(\frac{e\cos(x)-e\sin(x)}{\cos(x)+\sin(x)}\right)}}\,dx`,
      },
      { formula: tex`\int_0^1\frac{\log(x)}{x}\sum_{n=1}^{\infty}\frac{x^n}{\sqrt{x^n}+1}\,dx` },
      { formula: tex`\int_0^{\frac12}\cot(x-3)\cot(x-4)\cot(x-5)\,dx` },
    ],
  },
  {
    id: 'semifinals',
    title: 'Semifinals',
    problems: [
      {
        formula: tex`\int_1^{10^{10}}\frac{1}{\lfloor\log_{10}(x)\rfloor+1}\left(\sum_{n=1}^{\lfloor\log_{10}(x)\rfloor+1}
          \left\lfloor\frac{x}{10^{n-1}}\right\rfloor-10\left\lfloor\frac{x}{10^n}\right\rfloor\right)\,dx`,
      },
      { formula: tex`\lim_{n\to\infty}\left(\int_0^1x^n(1-x)^n\,dx\right)^{1/n}` },
      {
        formula: tex`\int_0^{\infty}\sum_{n=1}^{\infty}\frac{\sin\bigl(\pi(\frac1n+n)\bigr)+\sin\bigl(\pi(\frac1n-n)\bigr)}{1+x^n}\,dx`,
      },
      { formula: tex`\lim_{n\to0}n\int_0^{\frac1n}(1+\sin(nx))(1+\sin(x))^n\,dx` },
      { formula: tex`\int_{-\infty}^{\infty}1+\cosh(x)-\cosh^2(x)+\left|1+\cosh(x)-\cosh^2(x)\right|\,dx` },
      { formula: tex`\sum_{n=1}^{2025}\sum_{m=1}^{\infty}\int_0^{\pi}\frac{\sin(nx)\cos(mx)}{\sin(x)}\,dx` },
      { formula: tex`\int_0^{\infty}\frac1x\left(2e^{-x^4}+e^{-x^2}-e^{-x}+\frac{x-2}{x^2+1}\right)\,dx` },
      { formula: tex`\int_0^{2\sqrt{3}}\frac{\cos\bigl(\frac{d}{dx}\bigr)}{1+x^2}\,dx` },
      { formula: tex`\int_1^{\infty}\frac{\log(\log(x))}{x^2\sqrt{\log(x)}}\left(\sqrt{\pi\log(x)}-1\right)\,dx` },
      { formula: tex`\int_{-2\pi}^{2\pi}\frac{dx}{(1+\sec^4(x))(1+\sec^{4x}(x))}` },
      { formula: tex`\lim_{n\to\infty}\int_0^{\frac{\pi}{2}}\frac{x\log^{2n}(\tan(x))}{(2n)!}\,dx` },
      { formula: tex`\int_0^{\frac{\pi}{2}}\log(\sin(x))\log(\cos(x))\,dx` },
      { formula: tex`\int_0^{\frac{\pi}{2}}\frac{\log^2(\tan(x))}{1+\tan^4(x)}\,dx` },
      { formula: tex`\int_1^{\infty}\frac{\zeta(2\lfloor x\rfloor)}{\lfloor x\rfloor\lceil x\rceil 4^{\lfloor x\rfloor}}\,dx` },
      { formula: tex`\int_1^{e^e}\frac{\log(x)}{x}\log_{\log_{\log_{\ldots}(x)}(x)}(x)\,dx` },
    ],
  },
  {
    id: 'finals',
    title: 'Finals',
    problems: [
      {
        before: tex`Let $\Omega=\{k\in\mathbb{Z}_{\ge0}\mid k\equiv3\pmod{6}\}$. Find`,
        formula: tex`\int_0^{\frac{4\pi}{\sqrt{3}}}\sum_{n\in\Omega}\frac{x^n}{n!}\,dx`,
      },
      {
        formula: tex`\lim_{n\to\infty}\int_0^1\frac1x\operatorname{li}(x)\cos\left(\sqrt{3}\log(x)\right)\sin^2\left(\pi\left\{nx+x^n e^{-nx^2}\right\}\right)\,dx`,
        after: tex`where $\operatorname{li}(x)=\displaystyle\int_0^x\frac{dt}{\log(t)}$.`,
      },
      { formula: tex`\int_0^{\frac{\pi}{2}}\sum_{n=0}^{\infty}\frac{\csc^n(1)}{n!}\cdot\frac{\cos(n+\sec^2(x))}{\cos^2(x)}\,dx` },
      { formula: tex`\int_1^\infty\log\left(1+\frac{1}{\lceil x\rceil^2}\right)\left\lfloor\cos^2\left(\pi\cdot\frac{\lfloor x\rfloor!+1}{\lceil x\rceil}\right)\right\rfloor\,dx` },
      { formula: tex`\int_0^1\left(\frac1{\sqrt{1-x^4}}\right)^{dx}` },
      { formula: tex`\int_0^\infty\frac1x\sin\left(\frac2x\right)\sinh\left(\frac3x\right)\operatorname{csch}\left(\frac4x\right)\,dx` },
      { formula: tex`\int_{-\infty}^\infty\frac{e^{e^x+3x}}{(e^{e^x}-1)^2}\left(x-\frac12\right)\,dx` },
      { formula: tex`\int_0^\infty\frac{\log(x)\sin(x)}{x\sqrt{x}}(\log(x)+4)\,dx` },
      { formula: tex`\int_0^1\log(x)\log(1-x)\log(1+x)\,dx` },
      { formula: tex`\int_0^e x^{-\lfloor e/x\rfloor}\left(\frac{\lfloor e/x\rfloor-1}{\lfloor e/x\rfloor!}\right)\,dx` },
      { formula: tex`\int_0^\infty\frac{xe^{x-e^{1+x}}}{1+e^x}\,dx` },
      { formula: tex`\int_0^{\frac{\pi}{2}}e^{-\sec^2(x)}\log(\tan(x))\tan^4(x)\sec^4(x)\,dx` },
      { formula: tex`\int_0^1\frac{\log(-\log(x))}{1+\phi x+x^2}\,dx` },
      {
        formula: tex`\int_0^{\frac{\pi}{2}}\frac{\sqrt[3]{\sin(x)}\left(\log(\sin(x))-3\log\left(\sqrt[3]{\sin(x)}+\sqrt[3]{\cos(x)}\right)\right)}
          {\left(\sqrt[3]{\sin(x)}+\sqrt[3]{\cos(x)}\right)^7}\,dx`,
      },
      { formula: tex`\int_{-\infty}^{\infty}\prod_{n=1}^{\infty}\frac{\sin\left(x/F_{2n}\right)}{x/F_{2n}}\,dx` },
    ],
  },
  {
    id: 'kniff',
    title: 'Knavish Nonstandard Integral Function Finals (K.N.I.F.F.)',
    problems: [
      {
        formula: tex`\int_0^\infty\frac1x\sum_{k=1}^{\infty}
          \tan^{-1}\left(\frac{x\left(e^{(2k-1)\pi}-e^{5(2k-1)\pi}\right)}{\left(e^{5(2k-1)\pi}+1\right)\left(e^{(2k-1)\pi}+1\right)+x^2e^{6(2k-1)\pi}}\right)
          \tan^{-1}\left(\frac{x\left(2e^{6(2k-1)\pi}+e^{5(2k-1)\pi}+e^{(2k-1)\pi}\right)}{\left(e^{5(2k-1)\pi}+1\right)\left(e^{(2k-1)\pi}+1\right)-x^2e^{6(2k-1)\pi}}\right)\,dx`,
      },
      {
        before: tex`For $a\in\mathbb{O}_{\ge1}$, $b\in\mathbb{Z}$`,
        formula: tex`\int_0^\infty\sum_{k=0}^{a-1}\frac{k+ke^{kx}\cos\left(\frac{2\pi kb}{a}\right)}
          {1+2e^{kx}\cos\left(\frac{2\pi kb}{a}\right)+e^{2kx}}\,dx`,
      },
      { formula: tex`\frac{\int_0^1\sqrt[6]{x^{5/4}\sqrt{1-x}}\,dx}{\int_0^1\sqrt[4]{x\sqrt{1-x}}\,dx}` },
      {
        before: tex`Let $X_t=\displaystyle\int_0^t\frac{1}{1+W_s^2}\,dW_s$, where $W_s$ denotes a Wiener process. Find $\operatorname{Var}\left(X_{1/2}\right)$`,
      },
      {
        formula: tex`\int_0^\infty\cos(x)\prod_{n=0}^{50}\sum_{m=0}^{\infty}\frac{d^m}{d^mx}\left(\frac{\sin(x)}x\right)
          \frac{(-1)^mx^m}{m!}\left(\frac{2n}{2n+1}\right)^m\,dx`,
      },
      { formula: tex`\int_0^\infty\frac1x\sum_{n=1}^{\infty}\frac{n^x-1}{n^{2x}}\bigl(\log^2(n)-\log(n)+1\bigr)\,dx` },
      { formula: tex`\int_0^{\frac{\pi}{2}}x\left(x^2+x+1\right)(\sin(x)+\csc(x)+\cot(x))\,dx` },
      { formula: tex`\int_0^\infty\frac1x\sin(3\tan(x))\cosh(e\tan(x))\operatorname{csch}(\pi\tan(x))\sin(x)\,dx` },
      { formula: tex`\prod_{k=1}^{3^3}\int_0^{\frac{\pi}{2}}\frac{\sqrt[3]{\sin^{2k-1}(x)}}{\sin(x)}\,dx` },
      {
        before: tex`Define a function $f$, s.t. for all`,
        formula: tex`x=\frac{1}{a_1+\frac{1}{a_2+\cdots}}=[0;\,a_1,a_2,\ldots,a_m],\quad
          f(x)=\sum_{n=1}^m\frac{(-1)^{n+1}}{2^{a_1+\cdots+a_n-1}}`,
        after: tex`Find $\displaystyle\int_0^1 f(x)\,dx$`,
      },
    ],
  },
]
