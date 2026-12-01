export default function ErrorBox({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="box error" role="alert">
      <p>{error.message}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  )
}
