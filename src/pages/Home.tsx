import { useState, useRef, useEffect } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import {
  Code,
  Copy,
  Download,
  RefreshCw,
  Send,
  Trash2,
  ChevronDown,
  ChevronUp,
  Loader2,
  User,
  Bot
} from 'lucide-react'

// Agent ID from the PRD
const AGENT_ID = "696df02ae1e4c42b224b0e1f"

// TypeScript interfaces based on actual_test_response from schema
interface CodeResult {
  html: string
  css: string
  preview_ready: boolean
  design_notes: string
  improvements_made: string[]
}

interface AgentResponse extends NormalizedAgentResponse {
  result: CodeResult
}

interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: Date
  response?: AgentResponse
}

// Inline component: Message bubble
function MessageBubble({ message, onExpand }: { message: Message; onExpand?: () => void }) {
  const [isExpanded, setIsExpanded] = useState(true)

  if (message.role === 'user') {
    return (
      <div className="flex justify-end mb-4">
        <div className="flex items-start gap-2 max-w-[80%]">
          <div className="bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-3">
            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          </div>
          <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0">
            <User className="w-4 h-4 text-white" />
          </div>
        </div>
      </div>
    )
  }

  // Agent message
  const response = message.response
  const hasCode = response?.result?.html || response?.result?.css

  return (
    <div className="flex justify-start mb-4">
      <div className="flex items-start gap-2 max-w-[80%]">
        <div className="w-8 h-8 bg-purple-500 rounded-full flex items-center justify-center flex-shrink-0">
          <Bot className="w-4 h-4 text-white" />
        </div>
        <div className="bg-slate-700 text-slate-100 rounded-2xl rounded-tl-sm px-4 py-3">
          <p className="text-sm whitespace-pre-wrap mb-2">{message.content}</p>

          {response?.result?.design_notes && (
            <div className="mt-3 pt-3 border-t border-slate-600">
              <p className="text-xs text-slate-300 italic">{response.result.design_notes}</p>
            </div>
          )}

          {hasCode && (
            <div className="mt-3">
              <button
                onClick={() => {
                  setIsExpanded(!isExpanded)
                  onExpand?.()
                }}
                className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 transition-colors"
              >
                <Code className="w-3 h-3" />
                <span>{isExpanded ? 'Hide' : 'Show'} Code</span>
                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              {isExpanded && (
                <div className="mt-2 space-y-2">
                  {response.result.html && (
                    <div className="bg-slate-900 rounded p-2 overflow-x-auto">
                      <p className="text-xs text-slate-400 mb-1">HTML:</p>
                      <pre className="text-xs text-green-400 font-mono">
                        {response.result.html.substring(0, 200)}...
                      </pre>
                    </div>
                  )}
                  {response.result.css && (
                    <div className="bg-slate-900 rounded p-2 overflow-x-auto">
                      <p className="text-xs text-slate-400 mb-1">CSS:</p>
                      <pre className="text-xs text-blue-400 font-mono">
                        {response.result.css.substring(0, 200)}...
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Inline component: Code viewer with syntax highlighting
function CodeViewer({ code, language }: { code: string; language: 'html' | 'css' }) {
  const [copied, setCopied] = useState(false)

  const copyToClipboard = () => {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative h-full flex flex-col">
      <div className="flex items-center justify-between mb-2 px-3 py-2 bg-slate-800 rounded-t">
        <Badge variant="outline" className="text-xs border-slate-600 text-slate-300">
          {language.toUpperCase()}
        </Badge>
        <Button
          size="sm"
          variant="ghost"
          onClick={copyToClipboard}
          className="h-7 text-xs text-slate-300 hover:text-white hover:bg-slate-700"
        >
          <Copy className="w-3 h-3 mr-1" />
          {copied ? 'Copied!' : 'Copy'}
        </Button>
      </div>
      <ScrollArea className="flex-1 bg-slate-900 rounded-b">
        <pre className="p-4 text-xs font-mono text-slate-100 leading-relaxed">
          <code>{code}</code>
        </pre>
      </ScrollArea>
    </div>
  )
}

// Main component
export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [currentCode, setCurrentCode] = useState<{ html: string; css: string } | null>(null)
  const [previewKey, setPreviewKey] = useState(0)
  const [showCodePanel, setShowCodePanel] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleGenerate = async () => {
    if (!input.trim() || loading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const result = await callAIAgent(input.trim(), AGENT_ID)

      if (result.success && result.response.status === 'success') {
        const agentResponse = result.response as AgentResponse

        // Update current code for preview
        if (agentResponse.result?.html || agentResponse.result?.css) {
          setCurrentCode({
            html: agentResponse.result.html || '',
            css: agentResponse.result.css || ''
          })
          setShowCodePanel(true)
        }

        const agentMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'agent',
          content: agentResponse.result?.design_notes || 'Code generated successfully!',
          timestamp: new Date(),
          response: agentResponse
        }

        setMessages(prev => [...prev, agentMessage])
      } else {
        const errorMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'agent',
          content: result.response.message || 'Failed to generate code. Please try again.',
          timestamp: new Date()
        }
        setMessages(prev => [...prev, errorMessage])
      }
    } catch (error) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'agent',
        content: 'Network error. Please check your connection and try again.',
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const handleClear = () => {
    setMessages([])
    setCurrentCode(null)
    setInput('')
  }

  const handleRefreshPreview = () => {
    setPreviewKey(prev => prev + 1)
  }

  const handleDownload = () => {
    if (!currentCode?.html) return

    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Generated Page</title>
    <style>
${currentCode.css || ''}
    </style>
</head>
<body>
${currentCode.html}
</body>
</html>`

    const blob = new Blob([fullHtml], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'generated-page.html'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleGenerate()
    }
  }

  const getPreviewContent = () => {
    if (!currentCode?.html) return ''

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        ${currentCode.css || ''}
    </style>
</head>
<body>
    ${currentCode.html}
</body>
</html>`
  }

  return (
    <div className="h-screen bg-slate-900 flex">
      {/* Left Panel - Chat Interface */}
      <div className="w-2/5 border-r border-slate-700 flex flex-col">
        {/* Header */}
        <div className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <Code className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">HTML Builder</h1>
              <p className="text-xs text-slate-400">Code Generator Agent</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClear}
            className="text-slate-300 hover:text-white hover:bg-slate-700"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Clear
          </Button>
        </div>

        {/* Messages Area */}
        <ScrollArea className="flex-1 px-6 py-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4">
              <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-4">
                <Bot className="w-8 h-8 text-blue-400" />
              </div>
              <h2 className="text-xl font-semibold text-white mb-2">Welcome to HTML Builder</h2>
              <p className="text-slate-400 text-sm mb-6 max-w-md">
                Describe what you want to build, and I'll generate clean, modern HTML and CSS for you.
              </p>
              <div className="bg-slate-800 rounded-lg p-4 max-w-md">
                <p className="text-xs text-slate-400 mb-2">Try this example:</p>
                <p className="text-sm text-slate-200 italic">
                  "Create a modern login form with email and password fields"
                </p>
              </div>
            </div>
          ) : (
            <div>
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onExpand={() => {
                    if (msg.response?.result) {
                      setCurrentCode({
                        html: msg.response.result.html || '',
                        css: msg.response.result.css || ''
                      })
                    }
                  }}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input Area */}
        <div className="border-t border-slate-700 bg-slate-800 p-4">
          <div className="flex gap-2">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe what you want to build..."
              className="flex-1 min-h-[80px] max-h-[120px] bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus-visible:ring-blue-500 resize-none"
              disabled={loading}
            />
            <Button
              onClick={handleGenerate}
              disabled={loading || !input.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white self-end h-[80px] px-6"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generating
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Generate
                </>
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Press Enter to send, Shift+Enter for new line
          </p>
        </div>
      </div>

      {/* Right Panel - Preview & Code */}
      <div className="flex-1 flex flex-col">
        {/* Preview Section */}
        <div className="flex-1 flex flex-col border-b border-slate-700">
          <div className="bg-slate-800 border-b border-slate-700 px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Live Preview</h2>
              {currentCode?.html && (
                <Badge variant="outline" className="text-xs border-green-600 text-green-400">
                  Ready
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRefreshPreview}
                disabled={!currentCode?.html}
                className="text-slate-300 hover:text-white hover:bg-slate-700 h-8"
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Refresh
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDownload}
                disabled={!currentCode?.html}
                className="text-slate-300 hover:text-white hover:bg-slate-700 h-8"
              >
                <Download className="w-3 h-3 mr-1" />
                Download
              </Button>
            </div>
          </div>

          <div className="flex-1 bg-white relative">
            {currentCode?.html ? (
              <iframe
                key={previewKey}
                srcDoc={getPreviewContent()}
                title="Preview"
                sandbox="allow-scripts"
                className="w-full h-full border-0"
              />
            ) : (
              <div className="flex items-center justify-center h-full">
                <div className="text-center">
                  <Code className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-400 text-sm">Preview will appear here</p>
                  <p className="text-slate-500 text-xs mt-2">Generate some code to see it live</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Code Panel */}
        {currentCode?.html && (
          <div className="h-80 bg-slate-800 flex flex-col">
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-700">
              <h2 className="text-sm font-semibold text-white">Generated Code</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowCodePanel(!showCodePanel)}
                className="text-slate-300 hover:text-white hover:bg-slate-700 h-7"
              >
                {showCodePanel ? (
                  <>
                    <ChevronDown className="w-3 h-3 mr-1" />
                    Collapse
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3 h-3 mr-1" />
                    Expand
                  </>
                )}
              </Button>
            </div>

            {showCodePanel && (
              <Tabs defaultValue="html" className="flex-1 flex flex-col">
                <TabsList className="mx-4 mt-2 bg-slate-700 w-fit">
                  <TabsTrigger
                    value="html"
                    className="data-[state=active]:bg-slate-900 data-[state=active]:text-white text-slate-300"
                  >
                    HTML
                  </TabsTrigger>
                  <TabsTrigger
                    value="css"
                    className="data-[state=active]:bg-slate-900 data-[state=active]:text-white text-slate-300"
                  >
                    CSS
                  </TabsTrigger>
                </TabsList>

                <div className="flex-1 px-4 pb-4">
                  <TabsContent value="html" className="h-full mt-2">
                    <CodeViewer code={currentCode.html || ''} language="html" />
                  </TabsContent>
                  <TabsContent value="css" className="h-full mt-2">
                    <CodeViewer code={currentCode.css || ''} language="css" />
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
