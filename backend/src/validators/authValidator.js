const { body, param, validationResult } = require('express-validator');
const { ROLE_LIST } = require('../models/roles');

const validateLogin = [
  body('email').optional({ values: 'falsy' }).isEmail().withMessage('Email inválido').normalizeEmail(),
  body('password').optional({ values: 'falsy' }).notEmpty().withMessage('La contraseña es obligatoria')
];

const validateUserId = [
  param('id').isMongoId().withMessage('El identificador de usuario no es válido')
];

const validateCreateMember = [
  body('nombre').isString().trim().notEmpty().withMessage('El nombre es obligatorio')
    .isLength({ max: 100 }).withMessage('El nombre no puede exceder 100 caracteres'),
  body('email').isEmail().withMessage('Email inválido').normalizeEmail(),
  body('password').optional({ values: 'falsy' }).isString().isLength({ min: 8 }).withMessage('La contraseña debe tener al menos 8 caracteres'),
  body('role').isIn(ROLE_LIST).withMessage(`El rol debe ser uno de: ${ROLE_LIST.join(', ')}`)
];

const validateUpdateMember = [
  ...validateUserId,
  body('nombre').optional().isString().trim().notEmpty().withMessage('El nombre no puede estar vacío')
    .isLength({ max: 100 }).withMessage('El nombre no puede exceder 100 caracteres'),
  body('email').optional().isEmail().withMessage('Email inválido').normalizeEmail(),
  body('password').optional().isString().isLength({ min: 8 }).withMessage('La contraseña debe tener al menos 8 caracteres'),
  body('role').optional().isIn(ROLE_LIST).withMessage(`El rol debe ser uno de: ${ROLE_LIST.join(', ')}`)
];

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Datos inválidos',
      errors: errors.array().map(err => ({ field: err.path, message: err.msg }))
    });
  }
  next();
};

module.exports = {
  validateLogin,
  validateUserId,
  validateCreateMember,
  validateUpdateMember,
  handleValidationErrors
};
