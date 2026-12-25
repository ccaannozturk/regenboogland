package io.github.ccaannozturk.regenboogland.update;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Compares signing certificates by SHA-256 fingerprint. */
public final class Signers {
    private Signers() {}

    public static Set<String> fingerprints(List<byte[]> certs) {
        Set<String> out = new HashSet<>();
        if (certs != null) for (byte[] c : certs) out.add(Sha256.hex(c));
        return out;
    }

    /** Same non-empty set of certificates. */
    public static boolean same(List<byte[]> a, List<byte[]> b) {
        Set<String> fa = fingerprints(a);
        Set<String> fb = fingerprints(b);
        return !fa.isEmpty() && fa.equals(fb);
    }
}
