'use client'
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="zc-error"><h1>暂时无法加载 / Unable to load</h1><p>请稍后重试。如持续出现，请联系站点管理员检查连接配置。</p><button onClick={reset}>重试 / Retry</button></main> }
