package android.os;

import com.lab.LabRuntime;

import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;

public abstract class AsyncTask<Params, Progress, Result> {
    public enum Status { PENDING, RUNNING, FINISHED }

    public static final Executor SERIAL_EXECUTOR = Executors.newSingleThreadExecutor(AsyncTask::thread);
    public static final Executor THREAD_POOL_EXECUTOR = Executors.newCachedThreadPool(AsyncTask::thread);

    private volatile boolean cancelled;
    private volatile Status status = Status.PENDING;
    private FutureTask<Result> future;

    private static Thread thread(Runnable r) {
        Thread t = new Thread(r, "AsyncTask");
        t.setDaemon(true);
        return t;
    }

    protected void onPreExecute() { }

    @SuppressWarnings("unchecked")
    protected abstract Result doInBackground(Params... params);

    @SuppressWarnings("unchecked")
    protected void onProgressUpdate(Progress... values) { }

    protected void onPostExecute(Result result) { }
    protected void onCancelled() { }
    protected void onCancelled(Result result) { onCancelled(); }

    @SafeVarargs
    public final AsyncTask<Params, Progress, Result> execute(Params... params) {
        return executeOnExecutor(SERIAL_EXECUTOR, params);
    }

    @SafeVarargs
    public final AsyncTask<Params, Progress, Result> executeOnExecutor(Executor exec, Params... params) {
        if (status == Status.RUNNING) throw new IllegalStateException("Cannot execute task: the task is already running.");
        if (status == Status.FINISHED) throw new IllegalStateException("Cannot execute task: the task has already been executed (a task can be executed only once)");
        status = Status.RUNNING;
        onPreExecute();
        future = new FutureTask<>(() -> doInBackground(params));
        exec.execute(() -> {
            future.run();
            Result r = null;
            try {
                r = future.get();
            } catch (CancellationException | InterruptedException e) {
                cancelled = true;
            } catch (ExecutionException e) {
                Throwable cause = e.getCause();
                Thread.currentThread().getUncaughtExceptionHandler().uncaughtException(Thread.currentThread(), cause);
                return;
            }
            final Result result = r;
            LabRuntime.handler().post(() -> {
                if (cancelled) onCancelled(result);
                else onPostExecute(result);
                status = Status.FINISHED;
            });
        });
        return this;
    }

    @SafeVarargs
    protected final void publishProgress(Progress... values) {
        if (!cancelled) LabRuntime.handler().post(() -> onProgressUpdate(values));
    }

    public final boolean cancel(boolean mayInterruptIfRunning) {
        cancelled = true;
        return future != null && future.cancel(mayInterruptIfRunning);
    }

    public final boolean isCancelled() { return cancelled; }
    public final Status getStatus() { return status; }

    public final Result get() throws InterruptedException, ExecutionException {
        return future.get();
    }
}
