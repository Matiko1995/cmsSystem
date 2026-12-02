import { Login } from '@cms/ui/login'
import { previewMode } from '@cms/tenant'
export const dynamic = 'force-dynamic'
export default function LoginPage() { return <Login platform preview={previewMode()} /> }
