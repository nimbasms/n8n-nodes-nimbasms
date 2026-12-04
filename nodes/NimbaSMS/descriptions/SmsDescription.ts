import { INodeProperties } from 'n8n-workflow';

export const smsOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['message'],
			},
		},
		options: [
			{
				name: 'Send',
				value: 'send',
				description: 'Send a message through SMS, WhatsApp or email',
				action: 'Send a message',
			},
			{
				name: 'Verification OTP',
				value: 'verification',
				description: 'Send a verification code',
				action: 'Send a verification code',
			},
			{
				name: 'Verify Code',
				value: 'verify',
				description: 'Verify a code received by a recipient',
				action: 'Verify a code',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get many messages',
				action: 'Get many messages',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get a specific message',
				action: 'Get a message',
			},
		],
		default: 'send',
	},
];

export const smsFields: INodeProperties[] = [
	/* -------------------------------------------------------------------------- */
	/*                                 sms:send                                   */
	/* -------------------------------------------------------------------------- */
	{
		displayName: 'Channel',
		name: 'channel',
		type: 'options',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
			},
		},
		options: [
			{
				name: 'SMS',
				value: 'sms',
			},
			{
				name: 'WhatsApp',
				value: 'whatsapp',
			},
			{
				name: 'Email',
				value: 'email',
			},
		],
		default: 'sms',
		required: true,
		description: 'The delivery channel used to send the message',
	},
	{
		displayName: 'Sender Name',
		name: 'senderName',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getSenderNames',
		},
		options: [],
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['sms', 'whatsapp'],
			},
		},
		default: '',
		required: true,
		description: 'Select the sender name from available options',
		noDataExpression: true,
	},
	{
		displayName: 'Phone Numbers',
		name: 'contact',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
			multipleValueButtonText: 'Add Phone Number',
		},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['sms', 'whatsapp'],
			},
		},
		default: {},
		required: true,
		description: 'The recipient phone numbers (up to 50 numbers)',
		options: [
			{
				name: 'contact',
				displayName: 'Contact',
				values: [
					{
						displayName: 'Phone Number',
						name: 'phoneNumber',
						type: 'string',
						default: '',
						description: 'Phone number with country code',
						placeholder: '+224623000000',
					},
				],
			},
		],
	},
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['sms', 'whatsapp'],
			},
		},
		default: '',
		description:
			'The message content (max 665 characters for SMS, optional when a WhatsApp template is used)',
		placeholder: 'Your message content here...',
	},
	{
		displayName: 'Template Name',
		name: 'whatsappTemplateName',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['whatsapp'],
			},
		},
		default: '',
		required: true,
		description: 'The name of a validated WhatsApp template',
		placeholder: 'my_template',
	},
	{
		displayName: 'Template Variables',
		name: 'whatsappTemplateVariables',
		type: 'json',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['whatsapp'],
			},
		},
		default: {},
		description: 'Variables used by the WhatsApp template',
		placeholder: '{"body": {"1": "value 1", "2": "value 2"}}',
	},
	{
		displayName: 'Sender Email',
		name: 'emailSenderName',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'The verified email address used as the sender',
		placeholder: 'no-reply@example.com',
	},
	{
		displayName: 'Recipients',
		name: 'emailTo',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'Comma-separated list of recipient email addresses',
		placeholder: 'client@example.com, other@example.com',
	},
	{
		displayName: 'Subject',
		name: 'emailSubject',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'The email subject',
	},
	{
		displayName: 'Message',
		name: 'emailMessage',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		description: 'The plain text version of the email',
	},
	{
		displayName: 'HTML',
		name: 'emailHtml',
		type: 'string',
		typeOptions: {
			rows: 4,
		},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		description: 'The HTML version of the email',
	},
	{
		displayName: 'Reply To',
		name: 'emailReplyTo',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: '',
		description: 'Comma-separated list of reply-to email addresses',
		placeholder: 'support@example.com',
	},
	{
		displayName: 'Attachments',
		name: 'emailAttachments',
		type: 'json',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['send'],
				channel: ['email'],
			},
		},
		default: [],
		description: 'Email attachments with a filename and base64 encoded content',
		placeholder: '[{"filename": "invoice.pdf", "content": "<base64>"}]',
	},

	/* -------------------------------------------------------------------------- */
	/*                          message:verification                              */
	/* -------------------------------------------------------------------------- */
	{
		displayName: 'Channels',
		name: 'channels',
		type: 'multiOptions',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
			},
		},
		options: [
			{
				name: 'SMS',
				value: 'sms',
			},
			{
				name: 'WhatsApp',
				value: 'whatsapp',
			},
			{
				name: 'Email',
				value: 'email',
			},
		],
		default: ['sms'],
		required: true,
		description: 'The delivery channels used to send the verification code',
	},
	{
		displayName: 'Sender Name',
		name: 'senderNameVerification',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getSenderNames',
		},
		options: [],
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['sms', 'whatsapp'],
			},
		},
		default: '',
		required: true,
		description: 'Select the sender name from available options',
		noDataExpression: true,
	},
	{
		displayName: 'Phone Number',
		name: 'to',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['sms', 'whatsapp'],
			},
		},
		default: '',
		required: true,
		description: 'Phone number to send the verification code to',
		placeholder: '+224623000000',
	},
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		typeOptions: {
			rows: 3,
		},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['sms', 'whatsapp'],
			},
		},
		default: 'Code de confirmation Nimba SMS <1234>',
		description: 'Message template with <1234> placeholder for the verification code',
		placeholder: 'Code confirmation Nimba SMS <1234>',
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'Email address receiving the verification code',
		placeholder: 'client@example.com',
	},
	{
		displayName: 'Sender Email',
		name: 'emailSenderNameVerification',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'The verified email address used as the sender',
		placeholder: 'no-reply@example.com',
	},
	{
		displayName: 'Email Subject',
		name: 'emailSubjectVerification',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
				channels: ['email'],
			},
		},
		default: '',
		required: true,
		description: 'The subject of the verification email',
		placeholder: 'Your verification code',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verification'],
			},
		},
		options: [
			{
				displayName: 'Expiry Time (minutes)',
				name: 'expiry_time',
				type: 'number',
				typeOptions: {
					minValue: 5,
					maxValue: 30,
				},
				default: 5,
				description: 'Duration before the code expires (5-30 minutes)',
			},
			{
				displayName: 'Attempts',
				name: 'attempts',
				type: 'number',
				typeOptions: {
					minValue: 3,
					maxValue: 10,
				},
				default: 3,
				description: 'Number of attempts allowed (3-10)',
			},
			{
				displayName: 'Code Length',
				name: 'code_length',
				type: 'number',
				typeOptions: {
					minValue: 4,
					maxValue: 8,
				},
				default: 4,
				description: 'Length of the verification code (4-8 digits)',
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
				options: [
					{
						name: 'French',
						value: 'fr',
					},
					{
						name: 'English',
						value: 'en',
					},
				],
				default: 'fr',
				description: 'Language of the OTP template',
			},
			{
				displayName: 'WhatsApp Sender Name',
				name: 'whatsapp_sender_name',
				type: 'string',
				default: '',
				description: 'Sender name used specifically for the WhatsApp channel',
			},
			{
				displayName: 'Email Template Name',
				name: 'email_template_name',
				type: 'string',
				default: '',
				description: 'Email template containing the {{code}} placeholder',
			},
		],
	},

	/* -------------------------------------------------------------------------- */
	/*                            message:verify                                  */
	/* -------------------------------------------------------------------------- */
	{
		displayName: 'Verification ID',
		name: 'verificationId',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verify'],
			},
		},
		default: '',
		required: true,
		description: 'The ID of the verification request',
	},
	{
		displayName: 'Code',
		name: 'code',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['verify'],
			},
		},
		default: '',
		required: true,
		description: 'The verification code received by the recipient',
	},

	/* -------------------------------------------------------------------------- */
	/*                                sms:getAll                                 */
	/* -------------------------------------------------------------------------- */
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['getAll'],
			},
		},
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['getAll'],
				returnAll: [false],
			},
		},
		typeOptions: {
			minValue: 1,
		},
		default: 50,
		description: 'Max number of results to return',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['getAll'],
			},
		},
		options: [
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Search term to filter messages',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{
						name: 'Failure',
						value: 'failure',
					},
					{
						name: 'No Credit',
						value: 'no_credit',
					},
					{
						name: 'Not Available',
						value: 'not_available',
					},
					{
						name: 'Received',
						value: 'received',
					},
					{
						name: 'Sent',
						value: 'sent',
					},
				],
				default: 'sent',
				description: 'Filter by message status',
				noDataExpression: true,
			},
			{
				displayName: 'Offset',
				name: 'offset',
				type: 'number',
				typeOptions: {
					minValue: 0,
				},
				default: 0,
				description: 'The initial index from which to return the results',
			},
		],
	},

	/* -------------------------------------------------------------------------- */
	/*                                 sms:get                                   */
	/* -------------------------------------------------------------------------- */
	{
		displayName: 'Message ID',
		name: 'smsId',
		type: 'string',
		displayOptions: {
			show: {
				resource: ['message'],
				operation: ['get'],
			},
		},
		default: '',
		required: true,
		description: 'The ID of the message to retrieve',
	},
];
