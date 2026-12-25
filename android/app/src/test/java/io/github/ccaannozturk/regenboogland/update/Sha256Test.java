package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;

public class Sha256Test {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    @Test
    public void knownVectors() {
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", Sha256.hex(new byte[0]));
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                Sha256.hex("abc".getBytes(StandardCharsets.US_ASCII)));
    }

    @Test
    public void hashesFiles() throws Exception {
        File f = tmp.newFile();
        Files.write(f.toPath(), "abc".getBytes(StandardCharsets.US_ASCII));
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", Sha256.hex(f));
    }

    @Test
    public void comparisonIgnoresCaseAndRejectsOthers() {
        String h = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assertTrue(Sha256.sameHex(h, h.toUpperCase()));
        assertTrue(Sha256.sameHex(h, " " + h + "\n"));
        assertFalse(Sha256.sameHex(h, h.substring(0, 63) + "0"));
        assertFalse(Sha256.sameHex(h, null));
        assertTrue(Sha256.isValidHex(h));
        assertFalse(Sha256.isValidHex(h.substring(1)));
        assertFalse(Sha256.isValidHex(h.replace('b', 'g')));
    }

    @Test
    public void signerSetsCompareByFingerprint() {
        byte[] a = {1, 2, 3};
        byte[] b = {4, 5, 6};
        assertTrue(Signers.same(Arrays.asList(a, b), Arrays.asList(b, a)));
        assertFalse(Signers.same(Arrays.asList(a), Arrays.asList(b)));
        assertFalse(Signers.same(Arrays.asList(a), Arrays.asList(a, b)));
        assertFalse(Signers.same(Arrays.<byte[]>asList(), Arrays.<byte[]>asList()));
    }
}
