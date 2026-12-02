'use client'

import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'

export function RichEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const editor = useEditor({ extensions: [StarterKit], content: value, immediatelyRender: false, onUpdate: ({ editor }) => onChange(editor.getHTML()) })
  return <div className="cms-rich"><div className="cms-toolbar"><button type="button" onClick={() => editor?.chain().focus().toggleBold().run()}>粗体</button><button type="button" onClick={() => editor?.chain().focus().toggleItalic().run()}>斜体</button><button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>标题</button><button type="button" onClick={() => editor?.chain().focus().toggleBulletList().run()}>列表</button><button type="button" onClick={() => editor?.chain().focus().toggleBlockquote().run()}>引用</button><button type="button" onClick={() => editor?.chain().focus().undo().run()}>撤销</button></div><EditorContent editor={editor} /></div>
}
