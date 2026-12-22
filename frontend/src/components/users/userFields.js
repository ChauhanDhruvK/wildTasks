import { userTypes } from '../../config/statusConfig'

// Match the installed Zod email pattern and the existing Phase 5 mobile validator.
const emailPattern = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/
const mobilePattern = /^(?:[6-9]\d{9}|\+\d{8,15})$/

export function userInput(values, original) {
  const email = values.email.trim().toLowerCase()
  const mobile = values.mobile.trim()
  const { type } = values
  const changes = {}
  const errors = {}

  // PUT validates only supplied fields. Leave untouched older values in the sheet.
  if (original?.email.trim().toLowerCase() !== email) {
    changes.email = email
    if (!email) errors.email = 'Enter an email address.'
    else if (email.length > 254) errors.email = 'Use at most 254 characters.'
    else if (!emailPattern.test(email)) errors.email = 'Enter a valid email address.'
  }
  if (original?.mobile.trim() !== mobile) {
    changes.mobile = mobile
    if (!mobile) errors.mobile = 'Enter a mobile number.'
    else if (!mobilePattern.test(mobile)) {
      errors.mobile = 'Use 10 digits starting with 6–9 or + followed by 8–15 digits.'
    }
  }
  if (original?.type !== type) {
    changes.type = type
    if (!userTypes.some(option => option.value === type)) errors.type = 'Choose User or Admin.'
  }
  if (typeof values.isActive === 'boolean' && values.isActive !== original?.isActive) changes.isActive = values.isActive
  return { changes, errors }
}
