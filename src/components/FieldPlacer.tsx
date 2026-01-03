"use client"

import { useState, useCallback, useRef, useEffect } from 'react'
import { Button } from './ui/Button'

interface Field {
  id: string
  type: 'name' | 'signature'
  x: number
  y: number
  width: number
  height: number
  page: number
}

interface FieldPlacerProps {
  fields: Field[]
  onFieldsChange: (fields: Field[]) => void
  currentPage: number
  containerRef: React.RefObject<HTMLDivElement | null>
}

const FIELD_MIN_WIDTH = 50
const FIELD_MIN_HEIGHT = 20
const DEFAULT_FIELD_WIDTH = 200
const DEFAULT_FIELD_HEIGHT_SIGNATURE = 60
const DEFAULT_FIELD_HEIGHT_NAME = 30

type DragMode = 'move' | 'resize-se' | 'resize-sw' | 'resize-ne' | 'resize-nw' | null

export function FieldPlacer({
  fields,
  onFieldsChange,
  currentPage,
  containerRef,
}: FieldPlacerProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null)
  const [dragMode, setDragMode] = useState<DragMode>(null)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [initialField, setInitialField] = useState<Field | null>(null)

  // Filter fields for current page
  const currentPageFields = fields.filter((f) => f.page === currentPage)

  const generateId = useCallback(() => {
    return `field-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  }, [])

  const addField = useCallback(
    (type: 'name' | 'signature') => {
      const container = containerRef.current
      if (!container) return

      const rect = container.getBoundingClientRect()
      const centerX = rect.width / 2 - DEFAULT_FIELD_WIDTH / 2
      const centerY =
        rect.height / 2 -
        (type === 'signature' ? DEFAULT_FIELD_HEIGHT_SIGNATURE : DEFAULT_FIELD_HEIGHT_NAME) / 2

      const newField: Field = {
        id: generateId(),
        type,
        x: Math.max(0, centerX),
        y: Math.max(0, centerY),
        width: DEFAULT_FIELD_WIDTH,
        height:
          type === 'signature' ? DEFAULT_FIELD_HEIGHT_SIGNATURE : DEFAULT_FIELD_HEIGHT_NAME,
        page: currentPage,
      }

      onFieldsChange([...fields, newField])
      setSelectedFieldId(newField.id)
    },
    [containerRef, currentPage, fields, generateId, onFieldsChange]
  )

  const deleteField = useCallback(
    (id: string) => {
      onFieldsChange(fields.filter((f) => f.id !== id))
      if (selectedFieldId === id) {
        setSelectedFieldId(null)
      }
    },
    [fields, onFieldsChange, selectedFieldId]
  )

  const updateField = useCallback(
    (id: string, updates: Partial<Field>) => {
      onFieldsChange(
        fields.map((f) => (f.id === id ? { ...f, ...updates } : f))
      )
    },
    [fields, onFieldsChange]
  )

  const getRelativePosition = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      const container = containerRef.current
      if (!container) return null

      const rect = container.getBoundingClientRect()
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      }
    },
    [containerRef]
  )

  const handleFieldMouseDown = useCallback(
    (e: React.MouseEvent, field: Field, mode: DragMode) => {
      e.preventDefault()
      e.stopPropagation()

      setSelectedFieldId(field.id)
      setDragMode(mode)
      setInitialField(field)

      const pos = getRelativePosition(e)
      if (pos) {
        setDragStart(pos)
      }
    },
    [getRelativePosition]
  )

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!dragMode || !dragStart || !initialField) return

      const pos = getRelativePosition(e)
      if (!pos) return

      const dx = pos.x - dragStart.x
      const dy = pos.y - dragStart.y

      let newX = initialField.x
      let newY = initialField.y
      let newWidth = initialField.width
      let newHeight = initialField.height

      if (dragMode === 'move') {
        newX = Math.max(0, initialField.x + dx)
        newY = Math.max(0, initialField.y + dy)
      } else if (dragMode === 'resize-se') {
        newWidth = Math.max(FIELD_MIN_WIDTH, initialField.width + dx)
        newHeight = Math.max(FIELD_MIN_HEIGHT, initialField.height + dy)
      } else if (dragMode === 'resize-sw') {
        const widthChange = -dx
        newWidth = Math.max(FIELD_MIN_WIDTH, initialField.width + widthChange)
        if (newWidth !== initialField.width) {
          newX = initialField.x - widthChange
        }
        newHeight = Math.max(FIELD_MIN_HEIGHT, initialField.height + dy)
      } else if (dragMode === 'resize-ne') {
        newWidth = Math.max(FIELD_MIN_WIDTH, initialField.width + dx)
        const heightChange = -dy
        newHeight = Math.max(FIELD_MIN_HEIGHT, initialField.height + heightChange)
        if (newHeight !== initialField.height) {
          newY = initialField.y - heightChange
        }
      } else if (dragMode === 'resize-nw') {
        const widthChange = -dx
        newWidth = Math.max(FIELD_MIN_WIDTH, initialField.width + widthChange)
        if (newWidth !== initialField.width) {
          newX = initialField.x - widthChange
        }
        const heightChange = -dy
        newHeight = Math.max(FIELD_MIN_HEIGHT, initialField.height + heightChange)
        if (newHeight !== initialField.height) {
          newY = initialField.y - heightChange
        }
      }

      updateField(initialField.id, {
        x: newX,
        y: newY,
        width: newWidth,
        height: newHeight,
      })
    },
    [dragMode, dragStart, initialField, getRelativePosition, updateField]
  )

  const handleMouseUp = useCallback(() => {
    setDragMode(null)
    setDragStart(null)
    setInitialField(null)
  }, [])

  // Add global mouse event listeners for dragging
  useEffect(() => {
    if (dragMode) {
      window.addEventListener('mousemove', handleMouseMove)
      window.addEventListener('mouseup', handleMouseUp)

      return () => {
        window.removeEventListener('mousemove', handleMouseMove)
        window.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [dragMode, handleMouseMove, handleMouseUp])

  // Deselect when clicking outside
  const handleContainerClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      setSelectedFieldId(null)
    }
  }, [])

  return (
    <div className="relative w-full h-full">
      {/* Toolbar */}
      <div className="absolute top-2 left-2 z-20 flex gap-2 bg-white rounded-lg shadow-lg p-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => addField('name')}
          leftIcon={
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
          }
        >
          Add Name Field
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => addField('signature')}
          leftIcon={
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
              />
            </svg>
          }
        >
          Add Signature Field
        </Button>
      </div>

      {/* Field overlay container */}
      <div
        className="absolute inset-0"
        onClick={handleContainerClick}
      >
        {currentPageFields.map((field) => {
          const isSelected = selectedFieldId === field.id
          const isSignature = field.type === 'signature'

          return (
            <div
              key={field.id}
              className={`
                absolute
                border-2 rounded
                cursor-move
                transition-shadow
                ${
                  isSelected
                    ? 'border-blue-500 shadow-lg'
                    : isSignature
                    ? 'border-purple-400 hover:border-purple-500'
                    : 'border-green-400 hover:border-green-500'
                }
                ${isSignature ? 'bg-purple-100/50' : 'bg-green-100/50'}
              `}
              style={{
                left: field.x,
                top: field.y,
                width: field.width,
                height: field.height,
              }}
              onMouseDown={(e) => handleFieldMouseDown(e, field, 'move')}
            >
              {/* Field label */}
              <div
                className={`
                  absolute -top-6 left-0
                  px-2 py-0.5
                  text-xs font-medium text-white
                  rounded-t
                  ${isSignature ? 'bg-purple-500' : 'bg-green-500'}
                `}
              >
                {isSignature ? 'Signature' : 'Name'}
              </div>

              {/* Delete button */}
              {isSelected && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteField(field.id)
                  }}
                  className="
                    absolute -top-6 -right-2
                    w-5 h-5
                    bg-red-500 hover:bg-red-600
                    rounded-full
                    flex items-center justify-center
                    text-white text-xs
                    shadow
                  "
                >
                  x
                </button>
              )}

              {/* Resize handles (only when selected) */}
              {isSelected && (
                <>
                  {/* SE handle */}
                  <div
                    className="absolute -bottom-1 -right-1 w-3 h-3 bg-blue-500 rounded-full cursor-se-resize"
                    onMouseDown={(e) => handleFieldMouseDown(e, field, 'resize-se')}
                  />
                  {/* SW handle */}
                  <div
                    className="absolute -bottom-1 -left-1 w-3 h-3 bg-blue-500 rounded-full cursor-sw-resize"
                    onMouseDown={(e) => handleFieldMouseDown(e, field, 'resize-sw')}
                  />
                  {/* NE handle */}
                  <div
                    className="absolute -top-1 -right-1 w-3 h-3 bg-blue-500 rounded-full cursor-ne-resize"
                    onMouseDown={(e) => handleFieldMouseDown(e, field, 'resize-ne')}
                  />
                  {/* NW handle */}
                  <div
                    className="absolute -top-1 -left-1 w-3 h-3 bg-blue-500 rounded-full cursor-nw-resize"
                    onMouseDown={(e) => handleFieldMouseDown(e, field, 'resize-nw')}
                  />
                </>
              )}

              {/* Field content placeholder */}
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
                {isSignature ? 'Sign here' : 'Name here'}
              </div>
            </div>
          )
        })}
      </div>

      {/* Instructions */}
      {currentPageFields.length === 0 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/90 rounded-lg shadow-lg px-4 py-2">
          <p className="text-sm text-gray-600">
            Click the buttons above to add fields to this page
          </p>
        </div>
      )}
    </div>
  )
}

export type { Field, FieldPlacerProps }
