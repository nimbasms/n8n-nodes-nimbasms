import { NimbaSMS } from '../nodes/NimbaSMS/NimbaSMS.node';
import {
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
} from 'n8n-workflow';
import * as GenericFunctions from '../nodes/NimbaSMS/GenericFunctions';

// Mock des fonctions génériques
jest.mock('../nodes/NimbaSMS/GenericFunctions');

const mockedGenericFunctions = GenericFunctions as jest.Mocked<typeof GenericFunctions>;

describe('NimbaSMS Node - Tests Simplifiés', () => {
	let nimbaSmsNode: NimbaSMS;
	let mockExecuteFunctions: jest.Mocked<IExecuteFunctions>;
	let mockLoadOptionsFunctions: jest.Mocked<ILoadOptionsFunctions>;

	beforeEach(() => {
		nimbaSmsNode = new NimbaSMS();
		jest.clearAllMocks();

		// Mock IExecuteFunctions
		mockExecuteFunctions = {
			getInputData: jest.fn(),
			getNodeParameter: jest.fn(),
			getCredentials: jest.fn(),
			getNode: jest.fn(),
			continueOnFail: jest.fn(),
			helpers: {
				returnJsonArray: jest.fn(),
			},
		} as unknown as jest.Mocked<IExecuteFunctions>;

		// Mock ILoadOptionsFunctions
		mockLoadOptionsFunctions = {
			getCredentials: jest.fn(),
			getCurrentNodeParameter: jest.fn(),
			getCurrentNodeParameters: jest.fn(),
			helpers: {
				request: jest.fn(),
			},
			getNode: jest.fn(),
		} as unknown as jest.Mocked<ILoadOptionsFunctions>;

		// Configuration par défaut des mocks
		mockExecuteFunctions.getInputData.mockReturnValue([{}] as INodeExecutionData[]);
		mockExecuteFunctions.continueOnFail.mockReturnValue(false);
		(mockExecuteFunctions.helpers.returnJsonArray as jest.Mock).mockImplementation((data: any) => data);
		mockExecuteFunctions.getNode.mockReturnValue({ name: 'Nimba SMS Test' } as any);
	});

	describe('Description du nœud', () => {
		it('devrait avoir les bonnes propriétés de base', () => {
			expect(nimbaSmsNode.description.displayName).toBe('Nimba SMS');
			expect(nimbaSmsNode.description.name).toBe('nimbaSMS');
			expect(nimbaSmsNode.description.version).toBe(1);
			expect(nimbaSmsNode.description.group).toEqual(['communication']);
		});

		it('devrait avoir les credentials requises', () => {
			expect(nimbaSmsNode.description.credentials).toEqual([
				{
					name: 'nimbaSmsApi',
					required: true,
				},
			]);
		});

		it('devrait avoir des propriétés définies', () => {
			expect(Array.isArray(nimbaSmsNode.description.properties)).toBe(true);
			expect(nimbaSmsNode.description.properties.length).toBeGreaterThan(0);
		});
	});

	describe('loadOptions - getSenderNames', () => {
		it('devrait charger les noms d\'expéditeur acceptés du canal courant', async () => {
			const mockResponse = {
				results: [
					{ name: 'Sender1', status: 'accepted' },
					{ name: 'Sender2', status: 'pending' },
					{ name: 'Sender3', status: 'accepted' },
				],
			};

			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockReturnValue('sms');
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue(mockResponse);

			const result = await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(
				mockLoadOptionsFunctions,
			);

			expect(mockedGenericFunctions.nimbaSmsApiRequest).toHaveBeenCalledWith(
				'GET',
				'sendernames',
				{},
				{ channel: 'sms' },
			);
			expect(result).toEqual([
				{ name: 'Sender1', value: 'Sender1' },
				{ name: 'Sender3', value: 'Sender3' },
			]);
		});

		it('devrait retourner un tableau vide en cas d\'erreur', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockRejectedValue(new Error('API Error'));

			const result = await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([]);
		});

		it('devrait utiliser le canal de vérification quand `channel` est absent', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => (name === 'channels' ? ['whatsapp'] : undefined),
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({ results: [] });

			await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(
				mockLoadOptionsFunctions,
			);

			expect(mockedGenericFunctions.nimbaSmsApiRequest).toHaveBeenCalledWith(
				'GET',
				'sendernames',
				{},
				{ channel: 'whatsapp' },
			);
		});

		it('devrait gérer un contexte sans getCurrentNodeParameter', async () => {
			const context = {
				getCredentials: jest.fn(),
				helpers: { request: jest.fn() },
				getNode: jest.fn(),
			} as unknown as ILoadOptionsFunctions;
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({ results: [] });

			const result = await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(context);

			expect(mockedGenericFunctions.nimbaSmsApiRequest).toHaveBeenCalledWith(
				'GET',
				'sendernames',
				{},
				{},
			);
			expect(result).toEqual([]);
		});

		it('devrait ignorer une réponse sans résultats', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({});

			const result = await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([]);
		});

		it('devrait accepter les senders sans statut', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [{ name: 'Sender1' }],
			});

			const result = await nimbaSmsNode.methods!.loadOptions!.getSenderNames.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([{ name: 'Sender1', value: 'Sender1' }]);
		});
	});

	describe('loadOptions - getTemplates', () => {
		it('devrait charger uniquement les templates actifs du canal courant', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => (name === 'channel' ? 'whatsapp' : undefined),
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [
					{
						name: 'order_shipped',
						status: 'active',
						variables: { body: [1, 2] },
					},
					{ name: 'draft', status: 'draft', variables: [] },
				],
			});

			const result = await nimbaSmsNode.methods!.loadOptions!.getTemplates.call(
				mockLoadOptionsFunctions,
			);

			expect(mockedGenericFunctions.nimbaSmsApiRequest).toHaveBeenCalledWith(
				'GET',
				'templates',
				{},
				{ channel: 'whatsapp' },
			);
			expect(result).toEqual([
				{
					name: 'order_shipped',
					value: 'order_shipped',
					description: 'Variables: body: 1, 2',
				},
			]);
		});

		it('devrait décrire les variables plats et ignorer les templates sans variables', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [
					{ name: 'flat', status: 'active', variables: ['prenom', 'code'] },
					{ name: 'empty', status: 'active', variables: [] },
					{ name: 'none', status: 'active' },
					{ name: 'section', status: 'active', variables: { header: 'Awa' } },
				],
			});

			const result = await nimbaSmsNode.methods!.loadOptions!.getTemplates.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([
				{ name: 'flat', value: 'flat', description: 'Variables: prenom, code' },
				{ name: 'empty', value: 'empty', description: undefined },
				{ name: 'none', value: 'none', description: undefined },
				{ name: 'section', value: 'section', description: 'Variables: header: Awa' },
			]);
		});

		it('devrait retourner un tableau vide en cas d\'erreur', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockRejectedValue(new Error('API Error'));

			const result = await nimbaSmsNode.methods!.loadOptions!.getTemplates.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([]);
		});

		it('devrait ignorer une réponse sans résultats', async () => {
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({});

			const result = await nimbaSmsNode.methods!.loadOptions!.getTemplates.call(
				mockLoadOptionsFunctions,
			);

			expect(result).toEqual([]);
		});
	});

	describe('resourceMapping - getTemplateVariables', () => {
		it('devrait générer les champs SMS/email à partir des variables du template', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'sms';
					if (name === 'templateName') return 'order_shipped';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [
					{
						name: 'order_shipped',
						status: 'active',
						variables: ['prenom', 'code'],
					},
				],
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields.map((field) => field.id)).toEqual(['prenom', 'code']);
			expect(result.fields.every((field) => field.type === 'string')).toBe(true);
		});

		it('devrait générer les champs WhatsApp par section et position', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'whatsapp';
					if (name === 'whatsappTemplateName') return 'order_shipped';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [
					{
						name: 'order_shipped',
						status: 'active',
						variables: { header: [1], body: [1, 2] },
					},
				],
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields.map((field) => field.id)).toEqual([
				'header.1',
				'body.1',
				'body.2',
			]);
		});

		it('devrait demander la sélection d\'un template si aucun n\'est choisi', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockReturnValue(undefined);

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields).toEqual([]);
			expect(result.emptyFieldsNotice).toContain('Select a template');
			expect(mockedGenericFunctions.nimbaSmsApiRequest).not.toHaveBeenCalled();
		});

		it('devrait gérer un contexte qui lève une erreur de paramètre', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(() => {
				throw new Error('Parameter unavailable');
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields).toEqual([]);
			expect(result.emptyFieldsNotice).toContain('Select a template');
		});

		it('devrait ignorer les positions non listées du template WhatsApp', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'whatsapp';
					if (name === 'whatsappTemplateName') return 'order_shipped';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [
					{
						name: 'order_shipped',
						status: 'active',
						variables: { header: 'Awa', body: [1] },
					},
				],
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields.map((field) => field.id)).toEqual(['body.1']);
		});

		it('devrait générer aucun champ pour un template sans variables', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'sms';
					if (name === 'templateName') return 'plain';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [{ name: 'plain', status: 'active' }],
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields).toEqual([]);
		});

		it('devrait signaler un template introuvable', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'sms';
					if (name === 'templateName') return 'missing';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({
				results: [{ name: 'other', status: 'active', variables: ['prenom'] }],
			});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields).toEqual([]);
			expect(result.emptyFieldsNotice).toContain('could not be found');
		});

		it('devrait signaler une réponse sans liste de templates', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'sms';
					if (name === 'templateName') return 'welcome';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue({});

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.emptyFieldsNotice).toContain('could not be found');
		});

		it('devrait signaler une erreur de chargement des variables', async () => {
			(mockLoadOptionsFunctions.getCurrentNodeParameter as jest.Mock).mockImplementation(
				(name: string) => {
					if (name === 'channel') return 'sms';
					if (name === 'templateName') return 'welcome';
					return undefined;
				},
			);
			mockedGenericFunctions.nimbaSmsApiRequest.mockRejectedValue(new Error('API Error'));

			const result = await nimbaSmsNode.methods!.resourceMapping!.getTemplateVariables.call(
				mockLoadOptionsFunctions,
			);

			expect(result.fields).toEqual([]);
			expect(result.emptyFieldsNotice).toContain('Unable to load');
		});
	});

	describe('Exécution du nœud', () => {
		it('devrait avoir une méthode execute', () => {
			expect(typeof nimbaSmsNode.execute).toBe('function');
		});

		it('devrait retourner un tableau de INodeExecutionData', async () => {
			// Mock simple pour account balance
			mockExecuteFunctions.getNodeParameter
				.mockReturnValueOnce('account') // resource
				.mockReturnValueOnce('getBalance'); // operation

			const mockBalance = { balance: 1000, currency: 'USD' };
			mockedGenericFunctions.nimbaSmsApiRequest.mockResolvedValue(mockBalance);

			const result = await nimbaSmsNode.execute.call(mockExecuteFunctions);

			expect(Array.isArray(result)).toBe(true);
			expect(result).toHaveLength(1);
			expect(Array.isArray(result[0])).toBe(true);
		});

		it('devrait gérer les erreurs avec continueOnFail', async () => {
			mockExecuteFunctions.continueOnFail.mockReturnValue(true);
			mockExecuteFunctions.getNodeParameter
				.mockReturnValueOnce('account') // resource
				.mockReturnValueOnce('getBalance'); // operation

			mockedGenericFunctions.nimbaSmsApiRequest.mockRejectedValue(new Error('API Error'));

			const result = await nimbaSmsNode.execute.call(mockExecuteFunctions);

			expect(result).toEqual([[{ json: { error: 'API Error' }, pairedItem: { item: 0 } }]]);
		});
	});

	describe('Structure des méthodes', () => {
		it('devrait avoir la structure methods définie', () => {
			expect(nimbaSmsNode.methods).toBeDefined();
			expect(nimbaSmsNode.methods?.loadOptions).toBeDefined();
			expect(nimbaSmsNode.methods?.loadOptions?.getSenderNames).toBeDefined();
		});
	});

	describe('Types et interfaces', () => {
		it('devrait implémenter INodeType', () => {
			expect(nimbaSmsNode).toHaveProperty('description');
			expect(nimbaSmsNode).toHaveProperty('execute');
			expect(nimbaSmsNode).toHaveProperty('methods');
		});

		it('devrait avoir une description conforme à INodeTypeDescription', () => {
			const desc = nimbaSmsNode.description;
			expect(desc).toHaveProperty('displayName');
			expect(desc).toHaveProperty('name');
			expect(desc).toHaveProperty('group');
			expect(desc).toHaveProperty('version');
			expect(desc).toHaveProperty('properties');
			expect(desc).toHaveProperty('credentials');
		});
	});
}); 