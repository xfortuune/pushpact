export function Logo({ small, className = '' }: { small?: boolean; className?: string }) {
  return (
    <div className={`font-display italic leading-none ${small ? 'text-2xl' : 'text-6xl'} ${className}`}>
      PUSH<span className="text-lime">PACT</span>
    </div>
  )
}
