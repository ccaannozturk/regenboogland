package io.github.ccaannozturk.regenboogland.update;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class VersionsTest {
    @Test
    public void codeDecidesNewer() {
        assertTrue(Versions.isNewer(10101, 10100));
        assertFalse(Versions.isNewer(10100, 10100));
        assertFalse(Versions.isNewer(9999, 10100));
    }

    @Test
    public void namesCompareNumerically() {
        assertTrue(Versions.compareNames("1.2.10", "1.2.9") > 0);
        assertTrue(Versions.compareNames("1.10.0", "1.9.9") > 0);
        assertEquals(0, Versions.compareNames("1.0", "1.0.0"));
        assertEquals(0, Versions.compareNames("v1.0.0", "1.0.0"));
        assertTrue(Versions.compareNames("2.0.0", "1.99.99") > 0);
        assertTrue(Versions.compareNames("0.9.0", "1.0.0") < 0);
    }

    @Test
    public void preReleaseIsLowerThanRelease() {
        assertTrue(Versions.compareNames("1.0.0-dev", "1.0.0") < 0);
        assertTrue(Versions.compareNames("1.0.1-dev", "1.0.0") > 0);
        assertTrue(Versions.compareNames("1.0.0-rc1", "1.0.0-rc2") < 0);
    }

    @Test
    public void codeFromNameMatchesReleaseWorkflow() {
        assertEquals(10000, Versions.codeFromName("1.0.0"));
        assertEquals(10203, Versions.codeFromName("v1.2.3"));
        assertEquals(120045, Versions.codeFromName("12.0.45"));
        assertEquals(10100, Versions.codeFromName("1.1"));
    }
}
