const express = require('express');
const salesController = require('../controllers/salesController');
const { authenticate, authorize } = require('../middlewares/authMiddleware');
const { ROLES } = require('../models/roles');
const { validateSale, validateSaleFilters, handleSaleValidationErrors } = require('../validators/salesValidator');

const router = express.Router();
const salesWriters = [ROLES.ADMIN, ROLES.PROPIETARIO, ROLES.OPERARIO];
const salesReaders = [...salesWriters, ROLES.CONTADOR];

router.post('/', authenticate, authorize(...salesWriters), validateSale, handleSaleValidationErrors, salesController.createSale);
router.get('/', authenticate, authorize(...salesReaders), validateSaleFilters, handleSaleValidationErrors, salesController.listSales);
router.get('/:id', authenticate, authorize(...salesReaders), salesController.getSale);

module.exports = router;
