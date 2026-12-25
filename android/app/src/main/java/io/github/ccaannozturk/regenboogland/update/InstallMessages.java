package io.github.ccaannozturk.regenboogland.update;

/** Maps PackageInstaller status codes to Dutch sentences for the parent. Plain ints so it can be unit tested. */
public final class InstallMessages {
    private InstallMessages() {}

    public static final int FAILURE = 1;
    public static final int FAILURE_BLOCKED = 2;
    public static final int FAILURE_ABORTED = 3;
    public static final int FAILURE_INVALID = 4;
    public static final int FAILURE_CONFLICT = 5;
    public static final int FAILURE_STORAGE = 6;
    public static final int FAILURE_INCOMPATIBLE = 7;
    public static final int FAILURE_TIMEOUT = 8;

    public static final String AUTO_BLOCKER_HINT =
            "Op Samsung-tablets kan Auto Blocker het installeren van updates buiten de Play Store tegenhouden. "
                    + "Ga naar Instellingen > Beveiliging en privacy > Auto Blocker, zet Auto Blocker uit, "
                    + "tik hier opnieuw op Installeren en zet Auto Blocker daarna weer aan.";

    public static String code(int status) {
        switch (status) {
            case FAILURE_BLOCKED: return "install_blocked";
            case FAILURE_ABORTED: return "install_aborted";
            case FAILURE_INVALID: return "install_invalid";
            case FAILURE_CONFLICT: return "install_conflict";
            case FAILURE_STORAGE: return "install_storage";
            case FAILURE_INCOMPATIBLE: return "install_incompatible";
            case FAILURE_TIMEOUT: return "install_timeout";
            default: return "install_failed";
        }
    }

    public static String message(int status) {
        switch (status) {
            case FAILURE_BLOCKED:
                return "De tablet heeft de installatie geblokkeerd. " + AUTO_BLOCKER_HINT
                        + " Controleer ook of ouderlijk toezicht of Play Protect de installatie niet tegenhoudt.";
            case FAILURE_ABORTED:
                return "De installatie is gestopt. Als je niet zelf op Annuleren hebt getikt, dan blokkeert de tablet de update waarschijnlijk. "
                        + AUTO_BLOCKER_HINT;
            case FAILURE_INVALID:
                return "Het updatebestand is niet geldig. Download de update opnieuw.";
            case FAILURE_CONFLICT:
                return "De update past niet bij de app op de tablet (andere sleutel). De bestaande app blijft ongewijzigd.";
            case FAILURE_STORAGE:
                return "Er is te weinig opslagruimte om de update te installeren. Maak ruimte vrij en probeer opnieuw.";
            case FAILURE_INCOMPATIBLE:
                return "Deze update past niet bij deze tablet (Android-versie te oud).";
            case FAILURE_TIMEOUT:
                return "De installatie duurde te lang. Probeer het opnieuw.";
            default:
                return "De installatie is mislukt. Probeer het opnieuw. " + AUTO_BLOCKER_HINT;
        }
    }
}
