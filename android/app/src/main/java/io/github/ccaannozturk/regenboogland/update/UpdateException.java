package io.github.ccaannozturk.regenboogland.update;

/** Failure of the update flow, with a short machine code and a Dutch sentence for the parent. */
public final class UpdateException extends Exception {
    private static final long serialVersionUID = 1L;

    public final String code;
    public final String userMessage;

    public UpdateException(String code, String userMessage) {
        this(code, userMessage, null);
    }

    public UpdateException(String code, String userMessage, Throwable cause) {
        super(code + ": " + userMessage, cause);
        this.code = code;
        this.userMessage = userMessage;
    }

    public static UpdateException network(Throwable cause) {
        return new UpdateException("network",
                "Er is geen verbinding met internet, of GitHub is nu niet bereikbaar. Controleer de wifi en probeer het later opnieuw.",
                cause);
    }

    public static UpdateException manifest(String detail) {
        return new UpdateException("manifest",
                "De update-informatie is niet goed (" + detail + "). Probeer het later opnieuw.");
    }

    public static UpdateException host(String url) {
        return new UpdateException("host",
                "De update wijst naar een adres dat niet is toegestaan. Er is niets gedownload.");
    }

    public static UpdateException size() {
        return new UpdateException("size",
                "Het gedownloade bestand heeft niet de verwachte grootte. Probeer de download opnieuw.");
    }

    public static UpdateException hash() {
        return new UpdateException("hash",
                "Het gedownloade bestand is beschadigd of niet echt (controlecode klopt niet). Het is verwijderd; probeer opnieuw.");
    }

    public static UpdateException notApk() {
        return new UpdateException("package", "Het gedownloade bestand is geen geldige app.");
    }

    public static UpdateException wrongPackage() {
        return new UpdateException("package", "Het gedownloade bestand is een andere app. Het wordt niet geinstalleerd.");
    }

    public static UpdateException notNewer() {
        return new UpdateException("version", "Het gedownloade bestand is niet nieuwer dan de versie op de tablet.");
    }

    public static UpdateException wrongSignature() {
        return new UpdateException("signature",
                "Het gedownloade bestand is met een andere sleutel ondertekend dan de app op de tablet. Het wordt niet geinstalleerd, zodat de voortgang van Mila veilig blijft.");
    }

    public static UpdateException storage(Throwable cause) {
        return new UpdateException("storage",
                "Er is te weinig opslagruimte op de tablet om de update op te slaan. Maak ruimte vrij en probeer opnieuw.", cause);
    }

    public static UpdateException cancelled() {
        return new UpdateException("cancelled", "De download is gestopt.");
    }
}
