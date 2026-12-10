import { smsOperations, smsFields } from '../../nodes/NimbaSMS/descriptions/SmsDescription';

describe('SmsDescription', () => {
	describe('smsOperations', () => {
		it('devrait être défini et exporté', () => {
			expect(smsOperations).toBeDefined();
			expect(Array.isArray(smsOperations)).toBe(true);
		});

		it('devrait avoir au moins une opération', () => {
			expect(smsOperations.length).toBeGreaterThan(0);
		});
	});

	describe('smsFields', () => {
		it('devrait être défini et exporté', () => {
			expect(smsFields).toBeDefined();
			expect(Array.isArray(smsFields)).toBe(true);
		});

		it('devrait avoir des champs pour les différentes opérations SMS', () => {
			const fieldNames = smsFields.map(field => field.name);
			
			// Vérifier que les champs principaux sont présents
			expect(fieldNames).toContain('channel');
			expect(fieldNames).toContain('senderName');
			expect(fieldNames).toContain('contact');
			expect(fieldNames).toContain('message');
			expect(fieldNames).toContain('messageType');
			expect(fieldNames).toContain('templateName');
			expect(fieldNames).toContain('templateVariables');
			expect(fieldNames).toContain('whatsappTemplateName');
			expect(fieldNames).toContain('whatsappVariablesInput');
			expect(fieldNames).toContain('whatsappTemplateVariablesFields');
			expect(fieldNames).toContain('whatsappTemplateVariables');
			expect(fieldNames).toContain('emailTo');
			expect(fieldNames).toContain('emailSubject');
			expect(fieldNames).toContain('channels');
			expect(fieldNames).toContain('to');
			expect(fieldNames).toContain('verificationId');
			expect(fieldNames).toContain('code');
			expect(fieldNames).toContain('returnAll');
			expect(fieldNames).toContain('limit');
			expect(fieldNames).toContain('smsId');
		});

		it('devrait exposer les opérations de vérification', () => {
			const operationValues = (smsOperations[0].options as Array<{ value: string }>).map(
				(option) => option.value,
			);
			expect(operationValues).toEqual(
				expect.arrayContaining(['send', 'verification', 'verify', 'getAll', 'get']),
			);
		});

		it('devrait avoir des champs avec les bonnes propriétés de base', () => {
			smsFields.forEach(field => {
				expect(field).toHaveProperty('name');
				expect(field).toHaveProperty('displayName');
				expect(field).toHaveProperty('type');
			});
		});
	});
}); 