import { useState, useEffect, useRef } from 'react'
import { create } from 'zustand'
import { useI18n } from '../locales'

interface InputDialogState {
  show: boolean
  title: string
  message: string
  defaultValue: string
  placeholder: string
  onConfirm: (value: string) => void
  showDialog: (config: {
    title: string
    message?: string
    defaultValue?: string
    placeholder?: string
    onConfirm: (value: string) => void
  }) => void
  hideDialog: () => void
}

export const useInputDialogStore = create<InputDialogState>((set) => ({
  show: false,
  title: '',
  message: '',
  defaultValue: '',
  placeholder: '',
  onConfirm: () => {},
  showDialog: (config) =>
    set({
      show: true,
      title: config.title,
      message: config.message || '',
      defaultValue: config.defaultValue || '',
      placeholder: config.placeholder || '',
      onConfirm: config.onConfirm
    }),
  hideDialog: () =>
    set({
      show: false,
      title: '',
      message: '',
      defaultValue: '',
      placeholder: '',
      onConfirm: () => {}
    })
}))

export const showInputDialog = (config: {
  title: string
  message?: string
  defaultValue?: string
  placeholder?: string
  onConfirm: (value: string) => void
}) => {
  useInputDialogStore.getState().showDialog(config)
}

const InputDialog = () => {
  const { show, title, message, defaultValue, placeholder, onConfirm, hideDialog } =
    useInputDialogStore()
  const { t } = useI18n()
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (show) {
      setValue(defaultValue)
      // Focus input after modal opens
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus()
          inputRef.current.select()
        }
      }, 50)
    }
  }, [show, defaultValue])

  if (!show) return null

  const handleConfirm = () => {
    const trimmedValue = value.trim()
    if (trimmedValue) {
      onConfirm(trimmedValue)
      hideDialog()
    }
  }

  const handleCancel = () => {
    hideDialog()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleConfirm()
    } else if (e.key === 'Escape') {
      handleCancel()
    }
  }

  return (
    <div className="config-form-overlay" onClick={handleCancel}>
      <div className="input-dialog" onClick={(e) => e.stopPropagation()}>
        <h3 className="input-dialog-title">{title}</h3>
        {message && <p className="input-dialog-message">{message}</p>}
        <input
          ref={inputRef}
          type="text"
          className="input-dialog-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          maxLength={100}
        />
        <div className="form-actions">
          <button className="cancel-btn" onClick={handleCancel}>
            {t('common.cancel')}
          </button>
          <button className="save-btn" onClick={handleConfirm}>
            {t('common.confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default InputDialog
