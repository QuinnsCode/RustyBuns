//! Without std, f32 and f64 have no exp, ln or the rest: libm's stand in, under the same names.
//! With std this module isn't built, so the std build calls exactly what it did before.

pub(crate) trait Float: Sized {
    fn abs(self) -> Self;
    fn exp(self) -> Self;
    fn exp2(self) -> Self;
    fn ln(self) -> Self;
    fn ln_1p(self) -> Self;
    fn sqrt(self) -> Self;
    fn tanh(self) -> Self;
    fn sin(self) -> Self;
    fn cos(self) -> Self;
    fn powf(self, p: Self) -> Self;
}

macro_rules! float {
    ($t:ty, $abs:ident, $exp:ident, $exp2:ident, $ln:ident, $ln_1p:ident, $sqrt:ident, $tanh:ident, $sin:ident, $cos:ident, $pow:ident) => {
        impl Float for $t {
            #[inline] fn abs(self) -> Self { libm::$abs(self) }
            #[inline] fn exp(self) -> Self { libm::$exp(self) }
            #[inline] fn exp2(self) -> Self { libm::$exp2(self) }
            #[inline] fn ln(self) -> Self { libm::$ln(self) }
            #[inline] fn ln_1p(self) -> Self { libm::$ln_1p(self) }
            #[inline] fn sqrt(self) -> Self { libm::$sqrt(self) }
            #[inline] fn tanh(self) -> Self { libm::$tanh(self) }
            #[inline] fn sin(self) -> Self { libm::$sin(self) }
            #[inline] fn cos(self) -> Self { libm::$cos(self) }
            #[inline] fn powf(self, p: Self) -> Self { libm::$pow(self, p) }
        }
    };
}

float!(f64, fabs, exp, exp2, log, log1p, sqrt, tanh, sin, cos, pow);
float!(f32, fabsf, expf, exp2f, logf, log1pf, sqrtf, tanhf, sinf, cosf, powf);
