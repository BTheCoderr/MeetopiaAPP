'use client'
import { useState } from 'react'

interface ReportModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (type: 'report' | 'improvement', reason: string, details: string) => void | Promise<void>
  reportedUserId?: string
}

export default function ReportModal({
  isOpen,
  onClose,
  onSubmit,
  reportedUserId
}: ReportModalProps) {
  const [type, setType] = useState<'report' | 'improvement'>('report')
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await onSubmit(type, reason, details)
      setReason('')
      setDetails('')
      setType('report')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const reportReasons = [
    'Nudity or sexual content',
    'Harassment',
    'Hate or threats',
    'Spam or scam',
    'Underage user',
    'Other'
  ]

  const improvementReasons = [
    'Bug report',
    'Feature request',
    'UI/UX suggestion',
    'Performance issue',
    'Other'
  ]

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-gray-900">
            {reportedUserId ? 'Report User' : 'Send Feedback'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-500"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {!reportedUserId && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Type
              </label>
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => setType('report')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium ${
                    type === 'report'
                      ? 'bg-red-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Report Issue
                </button>
                <button
                  type="button"
                  onClick={() => setType('improvement')}
                  className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium ${
                    type === 'improvement'
                      ? 'bg-brand text-white'
                      : 'bg-paper text-ink-soft hover:bg-paper'
                  }`}
                >
                  Suggest Improvement
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {type === 'report' ? 'Reason for report' : 'Type of improvement'}
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select a reason</option>
              {(type === 'report' ? reportReasons : improvementReasons).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Additional details
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={2000}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Please provide more information..."
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-quiet"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={type === 'report' ? 'btn bg-danger hover:bg-danger' : 'btn'}
            >
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
} 