package android.app;

public class RemoteServiceException extends android.util.AndroidRuntimeException {
    public RemoteServiceException(String message) { super(message); }

    public static class ForegroundServiceDidNotStartInTimeException extends RemoteServiceException {
        public ForegroundServiceDidNotStartInTimeException(String message) { super(message); }
    }

    public static class CannotPostForegroundServiceNotificationException extends RemoteServiceException {
        public CannotPostForegroundServiceNotificationException(String message) { super(message); }
    }
}
