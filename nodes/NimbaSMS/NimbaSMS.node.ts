import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
	IDataObject,
	GenericValue,
	NodeConnectionType,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	ResourceMapperField,
	ResourceMapperFields,
	ResourceMapperValue,
} from 'n8n-workflow';

import {
	nimbaSmsApiRequest,
	nimbaSmsApiRequestAllItems,
	validatePhoneNumber,
	validateEmail,
	formatPhoneNumber,
	validateMessage,
} from './GenericFunctions';


import { contactOperations, contactFields } from './descriptions/ContactDescription';
import { groupOperations, groupFields } from './descriptions/GroupDescription';
import { smsOperations, smsFields } from './descriptions/SmsDescription';
import { accountOperations, accountFields } from './descriptions/AccountDescription';
import { purchaseOperations, purchaseFields } from './descriptions/PurchaseDescription';

/**
 * Resolve the channel currently selected in the node UI.
 *
 * The "send" operation uses a `channel` parameter while the "verification"
 * operation uses a `channels` multi-select. Falling back to `channels` keeps
 * the sender name dropdown working for verification as well.
 */
function getSelectedChannel(context: ILoadOptionsFunctions): string | undefined {
	try {
		const channel = context.getCurrentNodeParameter?.('channel');
		if (typeof channel === 'string' && channel !== '') {
			return channel;
		}
	} catch {
		// Ignore: parameter may not exist for the current operation.
	}

	try {
		const channels = context.getCurrentNodeParameter?.('channels');
		if (Array.isArray(channels) && channels.length === 1) {
			return channels[0] as string;
		}
	} catch {
		// Ignore: parameter may not exist for the current operation.
	}

	return undefined;
}

/**
 * Build a short description of the variables expected by a template so the
 * user can fill the template variables field without leaving n8n.
 */
function describeTemplateVariables(template: IDataObject): string | undefined {
	const variables = template.variables;

	if (Array.isArray(variables)) {
		const names = variables.map((variable) => String(variable));
		return names.length > 0 ? `Variables: ${names.join(', ')}` : undefined;
	}

	if (variables && typeof variables === 'object') {
		const sections = Object.entries(variables as IDataObject).map(([section, positions]) =>
			Array.isArray(positions)
				? `${section}: ${positions.join(', ')}`
				: `${section}: ${String(positions)}`,
		);
		return sections.length > 0 ? `Variables: ${sections.join(' | ')}` : undefined;
	}

	return undefined;
}

/**
 * Build one resource mapper field per variable exposed by a template.
 *
 * SMS and email templates expose a flat list of variable names, while
 * WhatsApp templates expose positions grouped by section (header, body, ...).
 * WhatsApp fields use a `section.position` identifier that is converted back
 * to the nested API payload when the message is sent.
 */
function buildTemplateVariableFields(template: IDataObject): ResourceMapperField[] {
	const variables = template.variables;
	const fields: ResourceMapperField[] = [];

	const addField = (id: string, displayName: string) => {
		fields.push({
			id,
			displayName,
			defaultMatch: false,
			canBeUsedToMatch: false,
			required: false,
			display: true,
			type: 'string',
		});
	};

	if (Array.isArray(variables)) {
		for (const variable of variables) {
			const name = String(variable);
			addField(name, name);
		}
		return fields;
	}

	if (variables && typeof variables === 'object') {
		for (const [section, positions] of Object.entries(variables as IDataObject)) {
			if (!Array.isArray(positions)) {
				continue;
			}
			for (const position of positions) {
				const id = `${section}.${String(position)}`;
				addField(id, `${section} ${String(position)}`);
			}
		}
	}

	return fields;
}

function isResourceMapperValue(value: unknown): value is ResourceMapperValue {
	return (
		typeof value === 'object' &&
		value !== null &&
		('mappingMode' in value || 'schema' in value)
	);
}

/**
 * Convert the resource mapper value to the API `template_variables` payload.
 *
 * Empty values are ignored so the API can fall back to the account variables
 * for SMS and email. Plain objects are accepted as well to keep workflows that
 * used the legacy JSON field working.
 */
function normalizeTemplateVariables(
	raw: unknown,
	channel: string,
): IDataObject | undefined {
	if (!raw || typeof raw !== 'object') {
		return undefined;
	}

	if (!isResourceMapperValue(raw)) {
		const legacy = raw as IDataObject;
		return Object.keys(legacy).length > 0 ? legacy : undefined;
	}

	const values = (raw.value ?? {}) as Record<string, GenericValue>;
	const entries = Object.entries(values).filter(
		([, value]) => value !== undefined && value !== null && value !== '',
	);

	if (entries.length === 0) {
		return undefined;
	}

	if (channel === 'whatsapp') {
		const nested: IDataObject = {};
		for (const [key, value] of entries) {
			const separator = key.indexOf('.');
			if (separator === -1) {
				// Keep unexpected flat keys valid instead of dropping user input.
				nested[key] = value;
				continue;
			}
			const section = key.slice(0, separator);
			const position = key.slice(separator + 1);
			const sectionValues = (nested[section] as IDataObject) ?? {};
			sectionValues[position] = value;
			nested[section] = sectionValues;
		}
		return nested;
	}

	return Object.fromEntries(entries) as IDataObject;
}

export class NimbaSMS implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nimba SMS',
		name: 'nimbaSMS',
		icon: 'file:icons/nimbasms.svg',
		group: ['communication'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Send SMS, WhatsApp and email messages, manage contacts, and track delivery reports using the Nimba SMS API with ease.',
		defaults: {
			name: 'Nimba SMS',
		},
		inputs: [NodeConnectionType.Main],
		outputs: [NodeConnectionType.Main],
		credentials: [
			{
				name: 'nimbaSmsApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Message',
						value: 'message',
						description: 'Send and manage SMS, WhatsApp and email messages',
					},
					{
						name: 'Contact',
						value: 'contact',
						description: 'Manage contacts',
					},
					{
						name: 'Group',
						value: 'group',
						description: 'Manage contact groups',
					},
					{
						name: 'Account',
						value: 'account',
						description: 'Account information and billing',
					},
					{
						name: 'Purchase',
						value: 'purchase',
						description: 'View purchase history and invoices',
					},
					{
						name: 'Sender Name',
						value: 'senderName',
						description: 'Manage sender names',
					},
				],
				default: 'message',
			},
			...smsOperations,
			...smsFields,
			...contactOperations,
			...contactFields,
			...groupOperations,
			...groupFields,
			...accountOperations,
			...accountFields,
			...purchaseOperations,
			...purchaseFields,
		],
	};

	methods = {
		loadOptions: {
			async getSenderNames(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const returnData: INodePropertyOptions[] = [];
				const qs: IDataObject = {};
				const channel = getSelectedChannel(this);

				if (channel) {
					qs.channel = channel;
				}

				try {
					const response = await nimbaSmsApiRequest.call(this, 'GET', 'sendernames', {}, qs);

					if (response.results && Array.isArray(response.results)) {
						for (const senderName of response.results) {
							if (!senderName.status || senderName.status === 'accepted') {
								returnData.push({
									name: senderName.name,
									value: senderName.name,
								});
							}
						}
					}
				} catch (error) {
					// Return empty array on error to prevent blocking the UI
					return [];
				}

				return returnData;
			},
			async getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const returnData: INodePropertyOptions[] = [];
				const qs: IDataObject = {};
				const channel = getSelectedChannel(this);

				if (channel) {
					qs.channel = channel;
				}

				try {
					const response = await nimbaSmsApiRequest.call(this, 'GET', 'templates', {}, qs);

					if (response.results && Array.isArray(response.results)) {
						for (const template of response.results) {
							// Only active templates can be used to send a message.
							if (template.status && template.status !== 'active') {
								continue;
							}

							returnData.push({
								name: template.name,
								value: template.name,
								description: describeTemplateVariables(template),
							});
						}
					}
				} catch (error) {
					// Return empty array on error to prevent blocking the UI
					return [];
				}

				return returnData;
			},
		},
		resourceMapping: {
			async getTemplateVariables(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
				const channel = getSelectedChannel(this) ?? 'sms';
				const templateParameter =
					channel === 'whatsapp' ? 'whatsappTemplateName' : 'templateName';
				let templateName: string | undefined;

				try {
					const selected = this.getCurrentNodeParameter?.(templateParameter);
					if (typeof selected === 'string' && selected !== '') {
						templateName = selected;
					}
				} catch {
					templateName = undefined;
				}

				if (!templateName) {
					return {
						fields: [],
						emptyFieldsNotice: 'Select a template to load its variables.',
					};
				}

				const qs: IDataObject = {};
				if (channel) {
					qs.channel = channel;
				}

				try {
					const response = await nimbaSmsApiRequest.call(this, 'GET', 'templates', {}, qs);
					const templates = Array.isArray(response.results) ? response.results : [];
					const template = templates.find(
						(candidate: IDataObject) => candidate.name === templateName,
					);

					if (!template) {
						return {
							fields: [],
							emptyFieldsNotice: 'The selected template could not be found.',
						};
					}

					return { fields: buildTemplateVariableFields(template) };
				} catch (error) {
					return {
						fields: [],
						emptyFieldsNotice: 'Unable to load the template variables.',
					};
				}
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const length = items.length;
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < length; i++) {
			try {
				if (resource === 'message') {
					if (operation === 'send') {
						const channel = (this.getNodeParameter('channel', i) as string) || 'sms';
						const body: IDataObject = {};

						if (channel === 'email') {
							const emailSenderName = this.getNodeParameter('emailSenderName', i) as string;
							const emailTo = this.getNodeParameter('emailTo', i) as string;
							const messageType =
								(this.getNodeParameter('messageType', i, 'text') as string) || 'text';
							const emailReplyTo = this.getNodeParameter('emailReplyTo', i, '') as string;
							const emailAttachments = this.getNodeParameter(
								'emailAttachments',
								i,
								[],
							) as IDataObject[];

							const recipients = emailTo
								.split(',')
								.map((recipient) => recipient.trim())
								.filter((recipient) => recipient !== '');
							if (recipients.length === 0) {
								throw new NodeOperationError(
									this.getNode(),
									'No valid recipients provided. Please provide at least one email address.',
									{ itemIndex: i },
								);
							}
							for (const recipient of recipients) {
								if (!validateEmail(recipient)) {
									throw new NodeOperationError(
										this.getNode(),
										`Invalid email address "${recipient}".`,
										{ itemIndex: i },
									);
								}
							}

							const replyTo = emailReplyTo
								.split(',')
								.map((recipient) => recipient.trim())
								.filter((recipient) => recipient !== '');
							for (const recipient of replyTo) {
								if (!validateEmail(recipient)) {
									throw new NodeOperationError(
										this.getNode(),
										`Invalid reply-to email address "${recipient}".`,
										{ itemIndex: i },
									);
								}
							}

							body.to = recipients;
							body.sender_name = emailSenderName;
							body.channel = 'email';

							if (messageType === 'template') {
								// With a template, the API must not receive message, subject or html.
								const templateName = this.getNodeParameter('templateName', i, '') as string;
								const templateVariables = normalizeTemplateVariables(
									this.getNodeParameter('templateVariables', i, {}),
									'email',
								);

								if (!templateName) {
									throw new NodeOperationError(
										this.getNode(),
										'Template Name is required to send an email with a template.',
										{ itemIndex: i },
									);
								}

								body.template_name = templateName;
								if (templateVariables) {
									body.template_variables = templateVariables;
								}
							} else {
								const emailSubject = this.getNodeParameter('emailSubject', i) as string;
								const emailMessage = this.getNodeParameter('emailMessage', i, '') as string;
								const emailHtml = this.getNodeParameter('emailHtml', i, '') as string;

								body.subject = emailSubject;
								if (emailMessage) {
									body.message = emailMessage;
								}
								if (emailHtml) {
									body.html = emailHtml;
								}
							}

							if (replyTo.length > 0) {
								body.reply_to = replyTo;
							}
							if (Array.isArray(emailAttachments) && emailAttachments.length > 0) {
								body.attachments = emailAttachments;
							}
						} else {
							const senderName = this.getNodeParameter('senderName', i) as string;
							const contactsData = this.getNodeParameter('contact', i) as IDataObject;
							const contactList: string[] = [];
							if (contactsData.contact && Array.isArray(contactsData.contact)) {
								for (const contact of contactsData.contact as IDataObject[]) {
									if (contact.phoneNumber && typeof contact.phoneNumber === 'string') {
										contactList.push(contact.phoneNumber.trim());
									}
								}
							}

							if (contactList.length === 0) {
								throw new NodeOperationError(
									this.getNode(),
									`No valid contacts provided. Please provide at least one phone number.`,
									{ itemIndex: i },
								);
							}

							if (contactList.length > 50) {
								throw new NodeOperationError(
									this.getNode(),
									`Too many contacts. Maximum 50 contacts allowed.`,
									{ itemIndex: i },
								);
							}
							const formattedContacts = contactList.map((contact) => {
								if (!validatePhoneNumber(contact)) {
									throw new NodeOperationError(
										this.getNode(),
										`Invalid phone number "${contact}". Please provide a valid phone number.`,
										{ itemIndex: i },
									);
								}
								return formatPhoneNumber(contact);
							});

							body.to = formattedContacts;
							body.sender_name = senderName;

							if (channel === 'whatsapp') {
								// WhatsApp messages can only be sent with a template.
								const templateName = this.getNodeParameter(
									'whatsappTemplateName',
									i,
									'',
								) as string;
								const mappedVariables = normalizeTemplateVariables(
									this.getNodeParameter('whatsappTemplateVariablesFields', i, {}),
									'whatsapp',
								);
								const legacyVariables = this.getNodeParameter(
									'whatsappTemplateVariables',
									i,
									{},
								) as IDataObject;
								const templateVariables =
									mappedVariables ??
									(legacyVariables && Object.keys(legacyVariables).length > 0
										? legacyVariables
										: undefined);

								if (!templateName) {
									throw new NodeOperationError(
										this.getNode(),
										'Template Name is required to send a WhatsApp message.',
										{ itemIndex: i },
									);
								}

								body.channel = 'whatsapp';
								body.template_name = templateName;
								if (templateVariables) {
									body.template_variables = templateVariables;
								}
							} else {
								const messageType =
									(this.getNodeParameter('messageType', i, 'text') as string) || 'text';

								if (messageType === 'template') {
									// With a template, the API must not receive a message.
									const templateName = this.getNodeParameter('templateName', i, '') as string;
									const templateVariables = normalizeTemplateVariables(
										this.getNodeParameter('templateVariables', i, {}),
										'sms',
									);

									if (!templateName) {
										throw new NodeOperationError(
											this.getNode(),
											'Template Name is required to send an SMS with a template.',
											{ itemIndex: i },
										);
									}

									body.template_name = templateName;
									if (templateVariables) {
										body.template_variables = templateVariables;
									}
								} else {
									const message = this.getNodeParameter('message', i, '') as string;
									if (!message) {
										throw new NodeOperationError(
											this.getNode(),
											'Message is required to send an SMS.',
											{ itemIndex: i },
										);
									}
									if (!validateMessage(message)) {
										throw new NodeOperationError(
											this.getNode(),
											`Message too long. Maximum 665 characters allowed.`,
											{ itemIndex: i },
										);
									}
									body.message = message;
								}
							}
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'messages', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'verification') {
						const channels =
							(this.getNodeParameter('channels', i) as string[]) || ['sms'];
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						const usesPhone = channels.includes('sms') || channels.includes('whatsapp');
						const usesEmail = channels.includes('email');

						if (channels.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Please select at least one verification channel.',
								{ itemIndex: i },
							);
						}

						const body: IDataObject = { channels };

						if (usesPhone) {
							const senderName = this.getNodeParameter('senderNameVerification', i) as string;
							const to = this.getNodeParameter('to', i) as string;
							const message = this.getNodeParameter('message', i, '') as string;

							if (!validatePhoneNumber(to)) {
								throw new NodeOperationError(
									this.getNode(),
									`Invalid phone number "${to}". Please provide a valid phone number.`,
									{ itemIndex: i },
								);
							}
							if (message) {
								if (!message.includes('<1234>')) {
									throw new NodeOperationError(
										this.getNode(),
										`Message must contain <1234> placeholder for OTP code.`,
										{ itemIndex: i },
									);
								}
								if (message.length > 153) {
									throw new NodeOperationError(
										this.getNode(),
										`Message too long. Maximum 153 characters allowed for OTP verification.`,
										{ itemIndex: i },
									);
								}
								body.message = message;
							}

							body.to = formatPhoneNumber(to);
							body.sender_name = senderName;
						}

						if (usesEmail) {
							const email = this.getNodeParameter('email', i) as string;
							const emailSenderName = this.getNodeParameter(
								'emailSenderNameVerification',
								i,
							) as string;
							const emailSubject = this.getNodeParameter(
								'emailSubjectVerification',
								i,
							) as string;

							if (!validateEmail(email)) {
								throw new NodeOperationError(
									this.getNode(),
									`Invalid email address "${email}".`,
									{ itemIndex: i },
								);
							}

							body.email = email;
							body.email_sender_name = emailSenderName;
							body.email_subject = emailSubject;
						}

						if (!body.message) {
							body.message = 'Code de vérification : <1234>';
						}
						if (additionalFields.expiry_time) {
							body.expiry_time = additionalFields.expiry_time;
						}
						if (additionalFields.attempts) {
							body.attempts = additionalFields.attempts;
						}
						if (additionalFields.code_length) {
							body.code_length = additionalFields.code_length;
						}
						if (additionalFields.language) {
							body.language = additionalFields.language;
						}
						if (additionalFields.whatsapp_sender_name) {
							body.whatsapp_sender_name = additionalFields.whatsapp_sender_name;
						}
						if (additionalFields.email_template_name) {
							body.email_template_name = additionalFields.email_template_name;
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'verifications', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'verify') {
						const verificationId = this.getNodeParameter('verificationId', i) as string;
						const code = this.getNodeParameter('code', i) as string;

						if (!verificationId || !code) {
							throw new NodeOperationError(
								this.getNode(),
								'Both Verification ID and Code are required to verify a code.',
								{ itemIndex: i },
							);
						}

						const responseData = await nimbaSmsApiRequest.call(
							this,
							'PATCH',
							`verifications/${verificationId}`,
							{ code },
						);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (additionalFields.search) {
							qs.search = additionalFields.search;
						}
						if (additionalFields.status) {
							qs.status = additionalFields.status;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'messages',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'messages', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					} else if (operation === 'get') {
						const smsId = this.getNodeParameter('smsId', i) as string;
						const responseData = await nimbaSmsApiRequest.call(this, 'GET', `messages/${smsId}`);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					}
				} else if (resource === 'contact') {
					if (operation === 'create') {
						const numero = this.getNodeParameter('numero', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						if (!validatePhoneNumber(numero)) {
							throw new NodeOperationError(
								this.getNode(),
								`Invalid phone number "${numero}". Please provide a valid phone number.`,
								{ itemIndex: i },
							);
						}

						const body: IDataObject = {
							numero: formatPhoneNumber(numero),
						};

						if (additionalFields.name) {
							body.name = additionalFields.name;
						}
						if (additionalFields.groups) {
							const groups = (additionalFields.groups as string)
								.split(',')
								.map((group) => group.trim());
							body.groups = groups;
						}

						const responseData = await nimbaSmsApiRequest.call(this, 'POST', 'contacts', body);
						returnData.push({ json: responseData, pairedItem: { item: i } });
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;

						const qs: IDataObject = {};

						if (filters.search) {
							qs.search = filters.search;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'contacts',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (filters.offset) {
								qs.offset = filters.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'contacts', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'group') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;

						const qs: IDataObject = {};

						if (filters.search) {
							qs.search = filters.search;
						}
						if (filters.ordering) {
							qs.ordering = filters.ordering;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'groups',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (filters.offset) {
								qs.offset = filters.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'groups', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'account') {
					if (operation === 'getBalance') {
						const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'accounts');
						returnData.push({ json: responseData, pairedItem: { item: i } });
					}
				} else if (resource === 'purchase') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (additionalFields.payment_type) {
							qs.payment_type = additionalFields.payment_type;
						}
						if (additionalFields.start_date) {
							qs.start_date = additionalFields.start_date;
						}
						if (additionalFields.end_date) {
							qs.end_date = additionalFields.end_date;
						}

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'purchases',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(this, 'GET', 'purchases', {}, qs);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				} else if (resource === 'senderName') {
					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;

						const qs: IDataObject = {};

						if (returnAll) {
							const responseData = await nimbaSmsApiRequestAllItems.call(
								this,
								'results',
								'GET',
								'sendernames',
								{},
								qs,
							);
							responseData.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							qs.limit = limit;
							if (additionalFields.offset) {
								qs.offset = additionalFields.offset;
							}
							const responseData = await nimbaSmsApiRequest.call(
								this,
								'GET',
								'sendernames',
								{},
								qs,
							);
							const results = responseData.results || [];
							results.forEach((item: IDataObject) => {
								returnData.push({ json: item, pairedItem: { item: i } });
							});
						}
					}
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
