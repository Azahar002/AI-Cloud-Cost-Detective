interface Props {
  messages: string[]
  isRunning: boolean
}

export default function ProgressTracker({ messages, isRunning }: Props) {
  return (
    <div className="bg-gray-950 border border-gray-700 rounded-lg p-4 min-h-[8rem]">
      {messages.length === 0 && !isRunning && (
        <p className="text-gray-500 text-sm">Select a resource group and click Run Analysis.</p>
      )}

      <ol className="space-y-2">
        {messages.map((msg, i) => {
          const isLast = i === messages.length - 1
          const isCurrentStep = isLast && isRunning
          const isError = msg.startsWith('Error')

          return (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 w-5 h-5 flex items-center justify-center">
                {isCurrentStep ? (
                  <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin block" />
                ) : isError ? (
                  <span className="text-red-400 text-base leading-none">✗</span>
                ) : (
                  <span className="text-green-400 text-base leading-none">✓</span>
                )}
              </span>
              <span
                className={`text-sm leading-relaxed ${
                  isCurrentStep
                    ? 'text-blue-300'
                    : isError
                      ? 'text-red-400'
                      : isLast
                        ? 'text-white'
                        : 'text-gray-400'
                }`}
              >
                {msg}
              </span>
            </li>
          )
        })}
      </ol>

      {isRunning && messages.length === 0 && (
        <div className="flex items-center gap-3">
          <span className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin block shrink-0" />
          <span className="text-blue-300 text-sm">Starting...</span>
        </div>
      )}
    </div>
  )
}
