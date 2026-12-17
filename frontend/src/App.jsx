import { Check } from 'lucide-react'

export default function App() {
  return (
    <main className="home flex min-h-svh flex-col items-center justify-center px-4 pt-10 pb-[26svh] text-center">
      <img src="/pine.svg" alt="" className="mb-5 w-16 sm:w-20" />
      <h1 className="text-[clamp(3.5rem,7vw,5.5rem)] leading-none font-bold tracking-[-0.055em] text-[#103f30]">
        wild<span className="text-[#208055]">Tasks</span>
      </h1>
      <p className="mt-4 text-lg leading-snug font-medium tracking-[-0.02em] text-balance text-[#50685d] sm:text-[1.375rem]">
        Project and Field Operations Management System
      </p>
      <p className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-[#c4e6d0] bg-[#e4f5e9] px-4 py-2.5 text-sm font-semibold text-[#166441] sm:px-5 sm:text-base">
        <Check aria-hidden="true" className="size-5 shrink-0 rounded-full bg-[#218557] p-1 text-white" strokeWidth={3.5} />
        Frontend initialized successfully
      </p>
    </main>
  )
}
