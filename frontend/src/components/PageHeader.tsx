/** The top of inner pages: a large title and an optional intro. */
export default function PageHeader({ title, intro }: { title: string; intro?: string }) {
  return (
    <header className="site-container pt-8 md:pt-20">
      <div className="border-b border-paper-line pb-7 md:pb-14">
        <h1 className="text-4xl sm:text-5xl md:text-7xl">
          <span className="cut-in cut-in--now block">{title}</span>
        </h1>
        {intro && <p className="mt-4 max-w-[58ch] text-lg text-ink-2">{intro}</p>}
      </div>
    </header>
  )
}
