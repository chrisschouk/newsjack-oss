'use client'

export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center">
      <h1 className="text-6xl font-bold text-slate-700">500</h1>
      <p className="mt-4 text-lg text-slate-400">Something went wrong</p>
      <button onClick={reset} className="btn-gradient mt-8 rounded-lg px-6 py-3 text-sm font-medium">
        Try again
      </button>
    </div>
  )
}
