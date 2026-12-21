pragma circom 2.2.3;

// BLS12-381 Fr. A plain 255-bit decomposition allows a second representation x + Fr.
template FrBits() {
    signal input in;
    signal output out[255];
    component bits = Num2Bits(255);
    bits.in <== in;
    for (var i = 0; i < 255; i++) {
        out[i] <== bits.out[i];
    }

    component above = AboveFrConstant(52435875175126190479447740508185965837690552500527637822603658699938581184512);
    for (var j = 0; j < 255; j++) {
        above.bits[j] <== out[j];
    }
    above.out === 0;
}

// Compare a little-endian bit vector to a constant without reducing it modulo Fr.
template AboveFrConstant(bound) {
    signal input bits[255];
    signal output out;
    signal greater[256];
    greater[0] <== 0;
    for (var i = 0; i < 255; i++) {
        if ((bound >> i) & 1) {
            greater[i + 1] <== bits[i] * greater[i];
        } else {
            greater[i + 1] <== bits[i] + (1 - bits[i]) * greater[i];
        }
    }
    out <== greater[255];
}
