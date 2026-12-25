package io.github.ccaannozturk.regenboogland.update;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Checks a downloaded APK before it is offered to the installer. */
final class ApkVerifier {
    private ApkVerifier() {}

    static void verify(Context ctx, File apk, UpdateManifest manifest) throws UpdateException {
        PackageManager pm = ctx.getPackageManager();
        PackageInfo archive = archiveInfo(pm, apk);
        if (archive == null) throw UpdateException.notApk();
        if (!ctx.getPackageName().equals(archive.packageName)) throw UpdateException.wrongPackage();

        long archiveCode = versionCode(archive);
        long installedCode;
        PackageInfo installed;
        try {
            installed = installedInfo(pm, ctx.getPackageName());
        } catch (PackageManager.NameNotFoundException e) {
            throw UpdateException.notApk();
        }
        installedCode = versionCode(installed);
        if (archiveCode != manifest.versionCode || !Versions.isNewer(archiveCode, installedCode)) {
            throw UpdateException.notNewer();
        }
        if (!Signers.same(signers(archive), signers(installed))) throw UpdateException.wrongSignature();
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo archiveInfo(PackageManager pm, File apk) {
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        return pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo installedInfo(PackageManager pm, String pkg) throws PackageManager.NameNotFoundException {
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        return pm.getPackageInfo(pkg, flags);
    }

    @SuppressWarnings("deprecation")
    static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static List<byte[]> signers(PackageInfo info) {
        List<byte[]> out = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 28) {
            SigningInfo si = info.signingInfo;
            if (si == null) return out;
            Signature[] sigs = si.hasMultipleSigners() ? si.getApkContentsSigners() : si.getSigningCertificateHistory();
            if (sigs == null) return out;
            // With a rotation history the current signer is the last entry; with several signers all count.
            if (!si.hasMultipleSigners() && sigs.length > 0) {
                out.add(sigs[sigs.length - 1].toByteArray());
            } else {
                for (Signature s : sigs) out.add(s.toByteArray());
            }
        } else if (info.signatures != null) {
            for (Signature s : info.signatures) out.add(s.toByteArray());
        }
        return out;
    }
}
